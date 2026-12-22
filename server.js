/*
 * Servidor de SERPENTINA (la culebrita de papel).
 * Ejecutar:  node server.js     (abre http://localhost:3000)
 *
 * Modos:
 *  - comp  (Competitivo): pausas ganadas (3 + 1 cada 3 min), ranking principal.
 *  - libre (Libre):       pausas ilimitadas de hasta 1 hora, ranking aparte.
 *  - daily (Reto del día): mismo mapa para todos, 3 intentos, ranking de hoy.
 *
 * Anti-trampas:
 *  1. El servidor genera la semilla del mundo (el cliente no la elige).
 *  2. El cliente NO envía su puntaje: envía sus movimientos.
 *  3. El servidor repite la partida con la misma lógica y calcula el puntaje.
 *  4. Se verifica el tiempo real: no se puede jugar "en cámara rápida" ni "lenta".
 *  5. Cada sesión sirve una sola vez y caduca.
 *  6. Cada nombre es único y está protegido por una clave secreta del jugador.
 *  7. Límite de peticiones por IP y tamaño máximo de datos.
 *
 * Datos: lib/store.js (MongoDB en internet, archivo data/db.json en tu PC).
 * Fase 2: lib/admin.js (panel), lib/social.js (semana, perfil, amigos, retos), lib/clanes.js,
 *         lib/nombres.js (filtro de groserías).
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Core = require('./shared/snake-core.js');
const Meta = require('./shared/meta.js');
const { createStore, emptyBest, bestOf } = require('./lib/store.js');
const { revisarNombre } = require('./lib/nombres.js');
const { createAdmin } = require('./lib/admin.js');
const { createSocial } = require('./lib/social.js');
const { createClans } = require('./lib/clanes.js');
const { createProgress } = require('./lib/progreso.js');

const PORT = Number(process.env.PORT) || 3000;
const TRUST_PROXY = process.env.TRUST_PROXY === '1'; // poner en 1 en Render
const PUBLIC_DIR = path.join(__dirname, 'public');

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;         // el modo libre permite pausas largas
const MAX_BODY = 600 * 1024;
const MAX_INPUTS = 80000;
const SPEED_TOLERANCE = 0.95;   // no puede durar menos del 95% del tiempo esperado
const SLOW_TOLERANCE = 1.15;    // ni más del 115%: frena el "speed hack" en cámara lenta (+ margen fijo)
const SLOW_MARGIN_MS = Number(process.env.SLOW_MARGIN_MS) || 20000;
const RESUME_COUNTDOWN_MS = 3500;
// Competitivo y reto: pausas ganadas (ver snake-core.js). Libre: ilimitadas, de hasta 1 hora.
const LIBRE_PAUSE_MAX_MS = 60 * 60 * 1000;
const LIBRE_MAX_PAUSES = 2000;
// Reto del día: mismo mundo para todos, 3 intentos, cambia a medianoche de Colombia (UTC-5).
const DAILY_TRIES = 3;
const DAY_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAILY_KEEP_DAYS = 7;
const RANK_LIMIT = 50;

const store = createStore({
  mongoUri: process.env.MONGODB_URI || '',
  dbName: process.env.MONGODB_DB || 'serpentina',
  dataFile: process.env.DATA_FILE || path.join(__dirname, 'data', 'db.json'),
});

// ---------- Utilidades ----------
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
function safeEqualHex(a, b) {
  const A = Buffer.from(String(a), 'hex'), B = Buffer.from(String(b), 'hex');
  return A.length === B.length && A.length > 0 && crypto.timingSafeEqual(A, B);
}
function cleanName(name) {
  if (typeof name !== 'string') return null;
  const n = name.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!/^[A-Za-z0-9ÁÉÍÓÚáéíóúÑñÜü _-]{3,16}$/.test(n)) return null;
  return n;
}
const cleanRegion = (r) => ((typeof r === 'string' && /^[A-Z]{2}$/.test(r)) ? r : 'XX');
const cleanMode = (m) => (['libre', 'daily', 'duel', 'tiempo'].includes(m) ? m : 'comp');   // "free" (versión vieja) = comp
const cleanRankMode = (m) => (['libre', 'daily', 'week', 'tiempo'].includes(m) ? m : 'comp');
const REPLAY_MODES = ['comp', 'libre', 'tiempo', 'daily'];
// Reglas de pausa: el modo libre es el único con pausas ilimitadas
const isLibre = (m) => m === 'libre';
const START_TIME = Date.now();

async function authPlayer(playerId, key) {
  if (typeof playerId !== 'string' || typeof key !== 'string') return null;
  if (!/^[a-f0-9]{32}$/.test(playerId) || !/^[a-f0-9]{64}$/.test(key)) return null;
  const p = await store.getPlayer(playerId);
  if (!p) return null;
  const h = sha256(key);
  return (p.keyHashes || []).some((x) => safeEqualHex(x, h)) ? p : null;
}

// ---------- Código de recuperación (para entrar desde otro equipo) ----------
// 8 caracteres sin letras que se confunden (sin I, L, O, 0, 1). Se guarda solo su huella (scrypt).
const REC_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function newRecoveryCode() {
  let c = '';
  for (let i = 0; i < 8; i++) c += REC_ALPHABET[crypto.randomInt(REC_ALPHABET.length)];
  return c.slice(0, 4) + '-' + c.slice(4);
}
const normalizeCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function hashCode(code, salt) {
  return crypto.scryptSync(normalizeCode(code), salt, 32, { N: 16384, r: 8, p: 1 }).toString('hex');
}
function recoveryRecord(code) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: hashCode(code, salt), createdAt: Date.now() };
}
const recoverFails = new Map(); // nombre → { count, until } (bloqueo temporal tras varios fallos)

// ---------- Reto del día ----------
const dayKey = (t = Date.now()) => new Date(t - DAY_OFFSET_MS).toISOString().slice(0, 10);
const msToNextDay = (t = Date.now()) => 86400000 - ((t - DAY_OFFSET_MS) % 86400000);
const keepDays = () => Array.from({ length: DAILY_KEEP_DAYS }, (_, i) => dayKey(Date.now() - i * 86400000));
async function dailySeed(day) {
  return crypto.createHmac('sha256', await store.getSecret()).update('daily:' + day).digest().readUInt32BE(0);
}

// El país se fija al registrarse (automático, por zona horaria) y no se puede cambiar.
// Jugadores de versiones viejas (sin país fijo) se corrigen una sola vez.
async function fixLegacyRegion(player, region) {
  if (player.regionLocked || region === undefined) return;
  player.region = cleanRegion(region); player.regionLocked = true;
  await store.updatePlayer(player._id, { region: player.region, regionLocked: true });
}

async function profileOf(p) {
  const day = dayKey();
  const e = await store.dailyGet(day, p._id);
  const best = p.best || emptyBest();
  const wk = await social.weekEntry(p._id);
  const clan = await clans.clanBrief(p);
  const clanRequests = clan && clan.role !== 'member' ? await store.col('solicitudes').count({ clanId: clan.id }) : 0;
  return {
    name: p.name, region: p.region || 'XX', games: p.games || 0,
    best: { comp: bestOf(p, 'comp').score, libre: bestOf(p, 'libre').score, tiempo: bestOf(p, 'tiempo').score },
    skin: p.skin || null,
    achievements: p.achievements || {}, hasRecovery: !!p.recovery,
    week: { best: wk ? wk.best : 0, nextInMs: social.msToNextWeek() },
    clan, badges: { ...(await social.badges(p._id)), clanRequests },
    duels: { wins: p.duelWins || 0, losses: p.duelLosses || 0 },
    progress: await progress.summary(p),
    daily: { day, tries: e ? e.tries : 0, triesLeft: DAILY_TRIES - (e ? e.tries : 0), best: e ? e.best : 0,
      nextInMs: msToNextDay() },
  };
}

// ---------- Sesiones de juego (en memoria) ----------
const sessions = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions) if (now - s.startedAt > SESSION_TTL_MS) sessions.delete(id);
  for (const [k, f] of recoverFails) if (now > f.until) recoverFails.delete(k);
}, 60000).unref();

// ---------- Límite de peticiones por IP ----------
const buckets = new Map();
function rateLimit(ip, action, max, windowMs) {
  const key = action + '|' + ip;
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now > b.reset) { b = { count: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.count++;
  return b.count <= max;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (now > b.reset) buckets.delete(k);
}, 60000).unref();

function clientIp(req) {
  if (TRUST_PROXY) {
    const f = req.headers['x-forwarded-for'];
    if (f) return String(f).split(',')[0].trim();
  }
  return req.socket.remoteAddress || '?';
}

// ---------- HTTP ----------
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'",
};
function send(res, status, obj, extra = {}) {
  res.writeHead(status, { ...SEC_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
  res.end(JSON.stringify(obj));
}
function readCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('too_big')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch { reject(new Error('bad_json')); }
    });
    req.on('error', reject);
  });
}

// Marca qué filas del ranking tienen repetición guardada (para mostrar el botón ▶)
async function markReplays(mode, rows, day) {
  if (!REPLAY_MODES.includes(mode) || !rows.length) return rows;
  const names = [...new Set(rows.map((r) => r.name))];
  const have = await store.col('repeticiones').find({ mode, name: { $in: names }, ...(mode === 'daily' ? { day } : {}) });
  const set = new Set(have.map((h) => h.name));
  for (const r of rows) r.replay = set.has(r.name);
  return rows;
}

// ---------- Fase 2: amigos, retos, clanes y panel de administración ----------
const social = createSocial({ store, send, cleanName });
const clans = createClans({ store, social });
const progress = createProgress({ store, dayKey });

async function deletePlayer(p) {
  if (p.clan) {
    const c = await store.col('clanes').get(p.clan.id);
    if (c) await clans.removeMember(c, p._id);
  }
  await store.deletePlayerData(p._id);
}

const admin = createAdmin({ store, send, rateLimit, clientIp, readCookie, hooks: {
  liveInfo: () => ({ openGames: sessions.size, uptimeMin: Math.round((Date.now() - START_TIME) / 60000),
    store: store.name, memoryMb: Math.round(process.memoryUsage().rss / 1048576) }),
  adminPlayerView: (p) => ({ id: p._id, name: p.name, region: p.region || 'XX', games: p.games || 0,
    comp: bestOf(p, 'comp').score, libre: bestOf(p, 'libre').score, createdAt: p.createdAt || 0,
    hasRecovery: !!p.recovery, devices: (p.keyHashes || []).length, clanRole: p.clan ? p.clan.role : null,
    level: Meta.levelInfo(p.xp || 0).level, scraps: p.scraps || 0 }),
  async playerAction(action, p, body) {
    if (action === 'rename') {
      const name = cleanName(body.name);
      if (!name) return { error: 'Nombre: 3 a 16 letras, números, espacio, _ o -' };
      const other = await store.getPlayerByName(name);
      if (other && other._id !== p._id) return { error: 'Ese nombre ya lo tiene otro jugador' };
      await store.updatePlayer(p._id, { name, nameLower: name.toLowerCase() });
      await store.col('retos').updateMany({ pid: p._id }, { $set: { name } });
      await store.col('solicitudes').updateMany({ pid: p._id }, { $set: { name } });
      await store.col('temporadas').updateMany({ pid: p._id }, { $set: { name } });
      await social.renameSnapshots(p._id, name);
      return { detail: name };
    }
    if (action === 'reset') {
      await store.updatePlayer(p._id, { best: emptyBest() });
      await store.col('retos').updateMany({ pid: p._id }, { $set: { best: 0, len: 0 } });
      await store.col('semanas').removeMany({ pid: p._id });
      await store.col('temporadas').removeMany({ pid: p._id });
      return { detail: 'récords y temporada en 0' };
    }
    if (action === 'scraps') {
      const n = Number(body.amount);
      if (!Number.isInteger(n) || n === 0 || Math.abs(n) > 5000) return { error: 'Cantidad entre -5000 y 5000' };
      if ((p.scraps || 0) + n < 0) return { error: `Solo tiene ${p.scraps || 0} recortes` };
      await store.col('jugadores').update({ _id: p._id }, { $inc: { scraps: n } });
      return { detail: `${n > 0 ? '+' : ''}${n} recortes` };
    }
    if (action === 'logout') {
      await store.updatePlayer(p._id, { keyHashes: [] });
      return { detail: 'sesión cerrada en todos sus equipos' };
    }
    if (action === 'delete') {
      if (String(body.confirm || '').trim().toLowerCase() !== p.nameLower) return { error: 'Escribe el nombre exacto para confirmar' };
      await deletePlayer(p);
      return { detail: 'cuenta borrada' };
    }
    return { error: 'Acción desconocida' };
  },
  clanAction: (action, c, body) => clans.adminAction(action, c, body),
} });

// Ranking de un modo: Mundo y País, Top 50 y el puesto del jugador "me" (por nombre)
async function rankingOf(mode, region, meName) {
  const day = dayKey();
  const meP = meName ? await store.getPlayerByName(meName) : null;
  if (mode === 'week') {
    const meE = meP ? await social.weekEntry(meP._id) : null;
    return { mode, region, week: social.weekKey(), nextInMs: social.msToNextWeek(),
      world: await social.weekRanking(null, RANK_LIMIT, meE),
      country: region !== 'XX' ? await social.weekRanking(region, RANK_LIMIT, meE) : { top: [], total: 0, rank: null, myScore: 0 } };
  }
  if (mode === 'daily') {
    const meE = meP ? await store.dailyGet(day, meP._id) : null;
    const [wTop, wInfo] = [await store.dailyRanking(day, null, RANK_LIMIT), await store.dailyRankInfo(day, null, meE)];
    const country = region !== 'XX'
      ? { top: await store.dailyRanking(day, region, RANK_LIMIT), ...(await store.dailyRankInfo(day, region, meE && meE.region === region ? meE : null)) }
      : { top: [], total: 0, rank: null };
    return { mode, region, day, world: { top: wTop, ...wInfo, myScore: meE ? meE.best : 0 },
      country: { ...country, myScore: meE ? meE.best : 0 } };
  }
  const myScore = meP ? bestOf(meP, mode).score : 0;
  const world = { top: await store.ranking(mode, null, RANK_LIMIT), ...(await store.rankInfo(mode, null, meP)), myScore };
  const country = region !== 'XX'
    ? { top: await store.ranking(mode, region, RANK_LIMIT), ...(await store.rankInfo(mode, region, meP && meP.region === region ? meP : null)), myScore }
    : { top: [], total: 0, rank: null, myScore };
  return { mode, region, world, country };
}

// ---------- API ----------
async function handleApi(req, res, url) {
  const ip = clientIp(req);

  if (req.method === 'GET' && url.pathname === '/api/ranking') {
    if (!rateLimit(ip, 'rank', 120, 60000)) return send(res, 429, { error: 'Demasiadas peticiones' });
    const mode = cleanRankMode(url.searchParams.get('mode'));
    const region = cleanRegion(url.searchParams.get('region') || '');
    const me = cleanName(url.searchParams.get('me') || '');
    const out = await rankingOf(mode, region, me);
    await markReplays(mode, out.world.top, out.day);
    await markReplays(mode, out.country.top, out.day);
    return send(res, 200, out);
  }

  // Repetición del récord de un jugador (para verla desde el ranking)
  if (req.method === 'GET' && url.pathname === '/api/replay') {
    if (!rateLimit(ip, 'replay', 60, 60000)) return send(res, 429, { error: 'Demasiadas peticiones' });
    const mode = REPLAY_MODES.includes(url.searchParams.get('mode')) ? url.searchParams.get('mode') : 'comp';
    const name = cleanName(url.searchParams.get('name') || '');
    const p = name ? await store.getPlayerByName(name) : null;
    if (!p) return send(res, 404, { error: 'Ese jugador no existe.' });
    const rid = mode === 'daily' ? `daily:${dayKey()}:${p._id}` : `${mode}:${p._id}`;
    const rp = await store.col('repeticiones').get(rid);
    if (!rp) return send(res, 404, { error: 'No hay repetición guardada de ese récord.' });
    return send(res, 200, { name: p.name, region: p.region, mode: rp.mode, seed: rp.seed, inputs: rp.inputs, ticks: rp.ticks,
      score: rp.score, length: rp.length, at: rp.at, hat: rp.hat, skin: rp.skin });
  }

  // Para mantener el servidor despierto (lo llama una tarea programada)
  if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/api/ping') {
    return send(res, 200, { ok: true, at: Date.now() });
  }

  // Compatibilidad con la versión anterior del navegador
  if (req.method === 'GET' && url.pathname === '/api/leaderboard') {
    if (!rateLimit(ip, 'lb', 120, 60000)) return send(res, 429, { error: 'Demasiadas peticiones' });
    const region = cleanRegion(url.searchParams.get('region') || '');
    const day = dayKey();
    return send(res, 200, {
      global: await store.ranking('comp', null, 10),
      regional: region !== 'XX' ? await store.ranking('comp', region, 10) : [],
      daily: { day, top: await store.dailyRanking(day, null, 10) }, region,
    });
  }

  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
    return send(res, 415, { error: 'Se esperaba JSON' });
  }
  let body;
  try { body = await readJson(req); }
  catch (e) { return send(res, e.message === 'too_big' ? 413 : 400, { error: 'Datos inválidos' }); }

  // Registrar nombre (único). Devuelve el código de recuperación UNA sola vez.
  if (url.pathname === '/api/register') {
    if (!rateLimit(ip, 'reg', 8, 3600000)) return send(res, 429, { error: 'Demasiados registros, espera un rato' });
    const name = cleanName(body.name);
    if (!name) return send(res, 400, { error: 'Nombre: 3 a 16 letras, números, espacio, _ o -' });
    const bad = revisarNombre(name);
    if (bad) return send(res, 400, { error: bad });
    const playerId = crypto.randomBytes(16).toString('hex');
    const key = crypto.randomBytes(32).toString('hex');
    const recovery = newRecoveryCode();
    const region = cleanRegion(body.region);
    const ok = await store.createPlayer({
      _id: playerId, name, nameLower: name.toLowerCase(), keyHashes: [sha256(key)], recovery: recoveryRecord(recovery),
      region, regionLocked: true, createdAt: Date.now(), games: 0, achievements: {}, best: emptyBest(),
    });
    if (!ok) return send(res, 409, { error: 'Ese nombre ya lo tiene otro jugador. Elige otro.' });
    return send(res, 200, { playerId, key, name, region, recovery });
  }

  // ¿Nombre disponible?
  if (url.pathname === '/api/check-name') {
    if (!rateLimit(ip, 'chk', 60, 60000)) return send(res, 429, { error: 'Demasiadas peticiones' });
    const name = cleanName(body.name);
    if (!name) return send(res, 200, { ok: false, reason: 'formato' });
    const bad = revisarNombre(name);
    if (bad) return send(res, 200, { ok: false, reason: 'filtro', message: bad });
    return send(res, 200, { ok: !(await store.getPlayerByName(name)) });
  }

  // Entrar desde otro equipo con nombre + código de recuperación
  if (url.pathname === '/api/recover') {
    if (!rateLimit(ip, 'recover', 8, 15 * 60000)) return send(res, 429, { error: 'Demasiados intentos. Espera 15 minutos.' });
    const name = cleanName(body.name);
    const low = name ? name.toLowerCase() : '';
    const f = recoverFails.get(low);
    if (f && f.count >= 5 && Date.now() < f.until) return send(res, 429, { error: 'Demasiados intentos con ese nombre. Espera 15 minutos.' });
    const p = name ? await store.getPlayerByName(name) : null;
    const ok = !!(p && p.recovery && safeEqualHex(p.recovery.hash, hashCode(body.code, p.recovery.salt)));
    if (!ok) {
      const cur = recoverFails.get(low) || { count: 0, until: 0 };
      recoverFails.set(low, { count: cur.count + 1, until: Date.now() + 15 * 60000 });
      return send(res, 401, { error: 'El nombre o el código no coinciden.' });
    }
    recoverFails.delete(low);
    const key = crypto.randomBytes(32).toString('hex');
    await store.addKeyHash(p._id, sha256(key));
    return send(res, 200, { playerId: p._id, key, name: p.name, region: p.region });
  }

  // Panel de administración (tiene su propia identificación)
  if (await admin.handle(req, res, url, body)) return;

  // A partir de aquí hace falta estar identificado
  const needsAuth = ['/api/profile', '/api/recovery/new', '/api/logout', '/api/start', '/api/finish',
    '/api/account/delete', '/api/player'];
  const social2 = /^\/api\/(friends|duel|clan|shop|missions|stats|season)(\/[a-z-]+)?$/.test(url.pathname);
  if (!needsAuth.includes(url.pathname) && !social2) return send(res, 404, { error: 'No encontrado' });
  const lim = { '/api/start': 40, '/api/finish': 40 }[url.pathname] || (social2 ? 90 : 60);
  if (!rateLimit(ip, url.pathname, lim, 60000)) return send(res, 429, { error: 'Demasiadas peticiones' });
  const player = await authPlayer(body.playerId, body.key);
  if (!player) return send(res, 401, { error: 'Jugador no válido' });

  if (url.pathname === '/api/profile') {
    await fixLegacyRegion(player, body.region);
    return send(res, 200, await profileOf(player));
  }

  // Crear (o cambiar) el código de recuperación. El anterior deja de servir.
  if (url.pathname === '/api/recovery/new') {
    const recovery = newRecoveryCode();
    await store.updatePlayer(player._id, { recovery: recoveryRecord(recovery) });
    return send(res, 200, { recovery });
  }

  // Perfil público, amigos, retos y clanes
  const extra = { clanBrief: clans.clanBrief, compRank: async (p) => (await store.rankInfo('comp', null, p)).rank,
    publicProgress: progress.publicInfo };
  if (url.pathname === '/api/player' || social2) {
    if (/^\/api\/(friends\/add|duel\/create|clan\/(create|join))$/.test(url.pathname) &&
        !rateLimit(ip, 'social-write', 30, 10 * 60000)) return send(res, 429, { error: 'Vas muy rápido. Espera un momento.' });
    const out = (await social.handle(url, body, player, extra)) || (await clans.handle(url, body, player)) ||
      (await progress.handle(url, body, player));
    return out ? send(res, out[0], out[1]) : send(res, 404, { error: 'No encontrado' });
  }

  // Borrar mi cuenta (pide escribir el nombre para confirmar)
  if (url.pathname === '/api/account/delete') {
    if (String(body.confirm || '').trim().toLowerCase() !== player.nameLower) {
      return send(res, 400, { error: 'Escribe tu nombre exacto para confirmar.' });
    }
    await deletePlayer(player);
    return send(res, 200, { ok: true });
  }

  // Cerrar sesión en este equipo (su clave deja de servir)
  if (url.pathname === '/api/logout') {
    await store.removeKeyHash(player._id, sha256(body.key));
    return send(res, 200, { ok: true });
  }

  if (url.pathname === '/api/start') {
    await fixLegacyRegion(player, body.region);
    let open = 0;
    for (const s of sessions.values()) if (s.playerId === player._id) open++;
    if (open >= 3) {
      for (const [id, s] of sessions) if (s.playerId === player._id) { sessions.delete(id); break; }
    }
    const mode = cleanMode(body.mode);
    let seed, day = null, triesLeft = null, duel = null;
    if (mode === 'duel') {
      const d = await social.duelStart(player, body.duelId);
      if (d.error) return send(res, 403, { error: d.error });
      seed = d.seed; duel = { id: body.duelId, side: d.side };
    } else if (mode === 'daily') {
      day = dayKey();
      const t = await store.dailyTry(day, player, DAILY_TRIES);   // el intento cuenta aunque abandones
      if (!t.ok) return send(res, 403, { error: 'Ya usaste tus 3 intentos del reto de hoy. Vuelve mañana.' });
      triesLeft = DAILY_TRIES - t.tries;
      seed = await dailySeed(day);
      store.pruneDaily(keepDays()).catch(() => {});
    } else {
      seed = crypto.randomBytes(4).readUInt32BE(0);
    }
    const sessionId = crypto.randomBytes(16).toString('hex');
    sessions.set(sessionId, { playerId: player._id, seed, startedAt: Date.now(), mode, day, duel });
    return send(res, 200, { sessionId, seed, mode, day, triesLeft, duelId: duel ? duel.id : null });
  }

  // Terminar partida → el servidor la repite y calcula el puntaje
  if (url.pathname === '/api/finish') {
    const sess = typeof body.sessionId === 'string' ? sessions.get(body.sessionId) : null;
    if (!sess || sess.playerId !== player._id) return send(res, 400, { error: 'Sesión inválida o expirada' });
    sessions.delete(body.sessionId); // un solo uso
    const mode = sess.mode;

    const { inputs, ticks } = body;
    if (!Array.isArray(inputs) || inputs.length > MAX_INPUTS) return send(res, 400, { error: 'Movimientos inválidos' });
    for (const it of inputs) {
      if (!Array.isArray(it) || it.length !== 2 || !Number.isInteger(it[0]) || !Number.isInteger(it[1]) ||
          it[0] < 0 || it[0] >= ticks || it[1] < 0 || it[1] > 3) {
        return send(res, 400, { error: 'Movimientos inválidos' });
      }
    }
    const pauses = body.pauses === undefined ? [] : body.pauses;
    const maxPauses = isLibre(mode) ? LIBRE_MAX_PAUSES : Core.CONFIG.PAUSES_MAX;
    if (!Array.isArray(pauses) || pauses.length > maxPauses) return send(res, 400, { error: 'Pausas inválidas' });
    let prevP = -1;
    for (const t of pauses) {
      if (!Number.isInteger(t) || t < prevP || t < 0 || t > ticks) return send(res, 400, { error: 'Pausas inválidas' });
      prevP = t;
    }

    const r = Core.replay(sess.seed, inputs, ticks, pauses, { timed: mode === 'tiempo' });
    if (!r.ok) {
      console.warn(`[rechazado] ${player.name} ip=${ip}: ${r.error}`);
      return send(res, 400, { error: 'Partida no válida' });
    }
    if (!isLibre(mode) && !Core.validPauses(r.markMs)) {
      console.warn(`[rechazado] ${player.name} ip=${ip}: pausas no ganadas`);
      return send(res, 400, { error: 'Partida no válida (pausas)' });
    }
    const elapsed = Date.now() - sess.startedAt;
    if (elapsed < r.minDurationMs * SPEED_TOLERANCE) {
      console.warn(`[rechazado] ${player.name} ip=${ip}: demasiado rápida (${elapsed} < ${r.minDurationMs})`);
      return send(res, 400, { error: 'Partida no válida (tiempo)' });
    }
    const perPause = (isLibre(mode) ? LIBRE_PAUSE_MAX_MS : Core.CONFIG.PAUSE_MAX_MS) + RESUME_COUNTDOWN_MS;
    if (elapsed > r.minDurationMs * SLOW_TOLERANCE + SLOW_MARGIN_MS + pauses.length * perPause) {
      console.warn(`[rechazado] ${player.name} ip=${ip}: demasiado lenta (${elapsed} > ${r.minDurationMs})`);
      return send(res, 400, { error: 'Partida no válida (tiempo)' });
    }

    const now = Date.now();
    const games = (player.games || 0) + 1;
    let prevBest, best, record = false, daily = null, ranks = null, duel = null, week = null;
    if (mode === 'duel') {
      duel = await social.duelFinish(sess.duel.id, sess.duel.side, player, r.score);
      prevBest = best = r.score;
    } else if (mode === 'daily') {
      const e = await store.dailyGet(sess.day, player._id);
      prevBest = e ? e.best : 0;
      record = r.score > 0 && await store.dailySetBestIfHigher(sess.day, player._id, r.score, r.length, now);
      const e2 = await store.dailyGet(sess.day, player._id);
      best = e2 ? e2.best : 0;
      const w = await store.dailyRankInfo(sess.day, null, e2);
      const c = player.region !== 'XX' ? await store.dailyRankInfo(sess.day, player.region, e2) : { rank: null, total: 0 };
      ranks = { world: w.rank, worldTotal: w.total, country: c.rank, countryTotal: c.total };
      daily = { day: sess.day, triesLeft: DAILY_TRIES - (e2 ? e2.tries : DAILY_TRIES) };
    } else {
      prevBest = bestOf(player, mode).score;
      record = r.score > 0 && await store.setBestIfHigher(player._id, mode, r.score, r.length, now);
      if (record) player.best = { ...player.best, [mode]: { score: r.score, len: r.length, at: now } };
      best = bestOf(player, mode).score;
      const w = await store.rankInfo(mode, null, player);
      const c = player.region !== 'XX' ? await store.rankInfo(mode, player.region, player) : { rank: null, total: 0 };
      ranks = { world: w.rank, worldTotal: w.total, country: c.rank, countryTotal: c.total };
      if (mode === 'comp') {
        const prevWeek = await social.weekEntry(player._id);
        const weekRecord = await social.recordWeek(player, r.score, r.length, now);
        const e = await social.weekEntry(player._id);
        week = { best: e ? e.best : 0, record: weekRecord && (!prevWeek || r.score > prevWeek.best) };
        if (Math.random() < 0.02) social.pruneWeeks().catch(() => {});
      }
    }

    // Logros (con los datos que el servidor mismo calculó)
    const g = { score: r.score, length: r.length, eaten: r.eaten, golds: r.golds, powers: r.powers || 0,
      ms: r.minDurationMs, pauses: pauses.length, mode, maxSpeed: Core.CONFIG.BASE_MS / Core.baseTickMs(r.eaten),
      maxCombo: r.maxCombo || 0, portals: r.portals || 0, timeUp: !!r.timeUp };
    const newAch = Meta.newAchievements(g, { ...player, games });
    await store.updatePlayer(player._id, {}, { games: 1 });
    const prog = await progress.onFinish(player, g, now);        // experiencia, recortes, misiones, temporada
    if (newAch.length) await store.addAchievements(player._id, Object.fromEntries(newAch.map((id) => [id, now])));
    // Repetición de los récords (se puede ver desde el ranking)
    if (record && REPLAY_MODES.includes(mode)) {
      const rid = mode === 'daily' ? `daily:${sess.day}:${player._id}` : `${mode}:${player._id}`;
      await store.col('repeticiones').update({ _id: rid }, { $set: { mode, day: sess.day || null, pid: player._id,
        name: player.name, region: player.region, seed: sess.seed, inputs, ticks, score: r.score, length: r.length,
        at: now, hat: player.hat || null, skin: player.skin || null } }, { upsert: true });
    }
    await store.addGame({ pid: player._id, name: player.name, region: player.region, mode, day: sess.day,
      score: r.score, length: r.length, eaten: r.eaten, golds: r.golds, powers: r.powers || 0,
      ms: r.minDurationMs, pauses: pauses.length, at: now });

    return send(res, 200, {
      mode, score: r.score, length: r.length, eaten: r.eaten, golds: r.golds, powers: r.powers || 0, ticks,
      maxCombo: r.maxCombo || 0, portals: r.portals || 0, timeUp: !!r.timeUp,
      best, prevBest, record, ranks, daily, duel, week, newAchievements: newAch, progress: prog,
    });
  }

  return send(res, 404, { error: 'No encontrado' });
}

// ---------- Archivos estáticos ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.json': 'application/json; charset=utf-8' };

function serveStatic(req, res, url) {
  let file;
  if (url.pathname === '/snake-core.js') file = path.join(__dirname, 'shared', 'snake-core.js');
  else if (url.pathname === '/meta.js') file = path.join(__dirname, 'shared', 'meta.js');
  else {
    let rel;
    const alias = { '/': 'index.html', '/admin': 'admin.html', '/privacidad': 'privacidad.html' };
    try { rel = alias[url.pathname] || decodeURIComponent(url.pathname).replace(/^\/+/, ''); }
    catch { res.writeHead(400, SEC_HEADERS); return res.end(); }
    file = path.normalize(path.join(PUBLIC_DIR, rel));
    if (!file.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403, SEC_HEADERS); return res.end(); }
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, SEC_HEADERS); return res.end('No encontrado'); }
    res.writeHead(200, { ...SEC_HEADERS, 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { res.writeHead(400); return res.end(); }
  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch((e) => { console.error(e); send(res, 500, { error: 'Error del servidor' }); });
  } else if (req.method === 'GET' || req.method === 'HEAD') {
    serveStatic(req, res, url);
  } else { res.writeHead(405, SEC_HEADERS); res.end(); }
});

async function shutdown() {
  console.log('Guardando antes de cerrar...');
  try { await store.close(); } catch (e) { console.error(e.message); }
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
process.on('SIGHUP', shutdown);   // en Windows: al cerrar la ventana negra

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') { console.error(`El puerto ${PORT} ya está en uso. Cierra la otra ventana del servidor.`); process.exit(1); }
  throw e;
});
(async () => {
  try { await store.init(); }
  catch (e) { console.error(`No se pudo abrir la base de datos (${store.name}): ${e.message}`); process.exit(1); }
  server.listen(PORT, () => console.log(`🐍 SERPENTINA lista en http://localhost:${PORT} (datos en ${store.name})`));
})();
