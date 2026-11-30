/*
 * Servidor de SERPENTINA (la culebrita de papel) — Node.js sin dependencias.
 * Ejecutar:  node server.js     (abre http://localhost:3000)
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
 * Ranking:
 *  - Top 10 mundial y Top 10 regional (por país del jugador).
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Core = require('./shared/snake-core.js');
const Meta = require('./shared/meta.js');

const PORT = Number(process.env.PORT) || 3000;
const TRUST_PROXY = process.env.TRUST_PROXY === '1'; // poner en 1 si usas Render/Railway
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

const SESSION_TTL_MS = 7 * 60 * 60 * 1000;
const MAX_BODY = 600 * 1024;
const MAX_INPUTS = 80000;
const SPEED_TOLERANCE = 0.95;   // no puede durar menos del 95% del tiempo esperado
const SLOW_TOLERANCE = 1.30;    // ni más del 130% (+ margen fijo)
const SLOW_MARGIN_MS = 20000;
// Pausas: máximo 3 por partida, cada una de máximo 60 s (+3 s de cuenta regresiva).
const MAX_PAUSES = 3;
const PAUSE_MAX_MS = 60000;
const RESUME_COUNTDOWN_MS = 3500;
// Reto del día: mismo mundo para todos, 3 intentos, cambia a medianoche de Colombia (UTC-5).
const DAILY_TRIES = 3;
const DAY_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAILY_KEEP_DAYS = 7;

// ---------- Base de datos ----------
// En tu PC: archivo data/db.json (sin instalar nada).
// En internet: si existe la variable MONGODB_URI, se guarda en MongoDB Atlas,
// porque los servidores gratis (como Render) borran sus archivos al reiniciar.
const MONGODB_URI = process.env.MONGODB_URI || '';

function fileStore() {
  return {
    name: 'archivo data/db.json',
    async load() {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { return null; }
    },
    async save(data) {
      const tmp = DB_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data));
      fs.renameSync(tmp, DB_FILE);
    },
  };
}

function mongoStore(uri) {
  const { MongoClient } = require('mongodb'); // solo se necesita en internet (npm install)
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
  let col = null;
  return {
    name: 'MongoDB Atlas',
    async load() {
      await client.connect();
      col = client.db(process.env.MONGODB_DB || 'serpentina').collection('estado');
      const doc = await col.findOne({ _id: 'main' });
      return doc ? JSON.parse(doc.json) : null;
    },
    // Se guarda todo el estado como un solo documento (cabe de sobra para miles de jugadores).
    async save(data) {
      await col.replaceOne({ _id: 'main' }, { _id: 'main', json: JSON.stringify(data), updatedAt: new Date() }, { upsert: true });
    },
  };
}

const store = MONGODB_URI ? mongoStore(MONGODB_URI) : fileStore();
let db = null;

function initDb(loaded) {
  db = loaded || {};
  if (!db.players) db.players = {};
  if (!db.names) db.names = {};
  if (!db.daily) db.daily = {};
  if (!db.meta) db.meta = {};
  // Secreto para la semilla del reto: así nadie puede calcular el mapa de mañana.
  if (!db.meta.secret) db.meta.secret = crypto.randomBytes(32).toString('hex');
  for (const p of Object.values(db.players)) if (!p.achievements) p.achievements = {};
}

// Guardado con retraso corto, sin dos guardados al mismo tiempo
let saveTimer = null, saving = false, dirty = false;
function saveDb() {
  dirty = true;
  if (saveTimer || saving) return;
  saveTimer = setTimeout(flushDb, MONGODB_URI ? 1500 : 500);
}
async function flushDb() {
  saveTimer = null;
  if (!dirty || saving) return;
  saving = true; dirty = false;
  try { await store.save(db); }
  catch (e) { console.error('No se pudo guardar:', e.message); dirty = true; }
  saving = false;
  if (dirty) saveDb();
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
function safeEqualHex(a, b) {
  const A = Buffer.from(a, 'hex'), B = Buffer.from(b, 'hex');
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

function authPlayer(playerId, key) {
  if (typeof playerId !== 'string' || typeof key !== 'string') return null;
  if (!/^[a-f0-9]{32}$/.test(playerId) || !/^[a-f0-9]{64}$/.test(key)) return null;
  const p = db.players[playerId];
  if (!p || !safeEqualHex(p.keyHash, sha256(key))) return null;
  return p;
}

// ---------- Sesiones de juego (en memoria) ----------
const sessions = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions) if (now - s.startedAt > SESSION_TTL_MS) sessions.delete(id);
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

// ---------- Utilidades HTTP ----------
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'",
};

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { ...SEC_HEADERS, 'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store' });
  res.end(body);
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

function cleanName(name) {
  if (typeof name !== 'string') return null;
  const n = name.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!/^[A-Za-z0-9ÁÉÍÓÚáéíóúÑñÜü _-]{3,16}$/.test(n)) return null;
  return n;
}
function cleanRegion(r) {
  return (typeof r === 'string' && /^[A-Z]{2}$/.test(r)) ? r : 'XX';
}

function board(limit, region) {
  return Object.values(db.players)
    .filter((p) => p.best > 0 && (!region || p.region === region))
    .sort((a, b) => b.best - a.best || a.bestAt - b.bestAt)
    .slice(0, limit)
    .map((p) => ({ name: p.name, score: p.best, length: p.bestLen, region: p.region || 'XX' }));
}

// ---------- Reto del día ----------
function dayKey(t = Date.now()) { return new Date(t - DAY_OFFSET_MS).toISOString().slice(0, 10); }
function msToNextDay(t = Date.now()) {
  const local = t - DAY_OFFSET_MS;
  return 86400000 - (local % 86400000);
}
function dailySeed(day) {
  return crypto.createHmac('sha256', db.meta.secret).update('daily:' + day).digest().readUInt32BE(0);
}
function dailyEntry(day, playerId, create) {
  if (!db.daily[day]) { if (!create) return null; db.daily[day] = {}; }
  if (!db.daily[day][playerId] && create) db.daily[day][playerId] = { best: 0, len: 0, at: 0, tries: 0 };
  return db.daily[day][playerId] || null;
}
function dailyBoard(day, limit) {
  const d = db.daily[day] || {};
  return Object.entries(d)
    .map(([pid, e]) => ({ pid, e }))
    .filter(({ pid, e }) => e.best > 0 && db.players[pid])
    .sort((a, b) => b.e.best - a.e.best || a.e.at - b.e.at)
    .slice(0, limit)
    .map(({ pid, e }) => ({ name: db.players[pid].name, score: e.best, length: e.len, region: db.players[pid].region || 'XX' }));
}
function dailyRank(day, playerId) {
  const d = db.daily[day] || {}, me = d[playerId];
  if (!me || me.best <= 0) return null;
  let r = 1;
  for (const [pid, e] of Object.entries(d)) {
    if (pid === playerId || !db.players[pid]) continue;
    if (e.best > me.best || (e.best === me.best && e.at < me.at)) r++;
  }
  return r;
}
function pruneDaily() {
  const keep = new Set();
  for (let i = 0; i < DAILY_KEEP_DAYS; i++) keep.add(dayKey(Date.now() - i * 86400000));
  for (const d of Object.keys(db.daily)) if (!keep.has(d)) delete db.daily[d];
}

// El país se fija al registrarse (automático, por zona horaria) y no se puede cambiar.
// Jugadores de versiones viejas (sin país fijo) se corrigen una sola vez.
function fixLegacyRegion(player, region) {
  if (player.regionLocked || region === undefined) return;
  player.region = cleanRegion(region);
  player.regionLocked = true;
  saveDb();
}

function profileOf(playerId, p) {
  const day = dayKey();
  const e = dailyEntry(day, playerId, false);
  return {
    name: p.name, region: p.region || 'XX', best: p.best, games: p.games,
    achievements: p.achievements || {},
    daily: { day, tries: e ? e.tries : 0, triesLeft: DAILY_TRIES - (e ? e.tries : 0), best: e ? e.best : 0,
      rank: dailyRank(day, playerId), nextInMs: msToNextDay() },
  };
}

function rankOf(player, region) {
  let r = 1;
  for (const p of Object.values(db.players)) {
    if (region && p.region !== region) continue;
    if (p.best > player.best || (p.best === player.best && p.bestAt < player.bestAt)) r++;
  }
  return r;
}

// ---------- API ----------
async function handleApi(req, res, url) {
  const ip = clientIp(req);

  if (req.method === 'GET' && url.pathname === '/api/leaderboard') {
    if (!rateLimit(ip, 'lb', 120, 60000)) return send(res, 429, { error: 'Demasiadas peticiones' });
    const region = cleanRegion(url.searchParams.get('region') || '');
    const day = dayKey();
    return send(res, 200, {
      global: board(10),
      regional: region !== 'XX' ? board(10, region) : [],
      daily: { day, top: dailyBoard(day, 10) },
      region,
    });
  }

  if (req.method !== 'POST') return send(res, 405, { error: 'Método no permitido' });
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
    return send(res, 415, { error: 'Se esperaba JSON' });
  }

  let body;
  try { body = await readJson(req); }
  catch (e) { return send(res, e.message === 'too_big' ? 413 : 400, { error: 'Datos inválidos' }); }

  // Registrar nombre (único)
  if (url.pathname === '/api/register') {
    if (!rateLimit(ip, 'reg', 8, 3600000)) return send(res, 429, { error: 'Demasiados registros, espera un rato' });
    const name = cleanName(body.name);
    if (!name) return send(res, 400, { error: 'Nombre: 3 a 16 letras, números, espacio, _ o -' });
    const lower = name.toLowerCase();
    if (db.names[lower]) return send(res, 409, { error: 'Ese nombre ya lo tiene otro jugador. Elige otro.' });
    const playerId = crypto.randomBytes(16).toString('hex');
    const key = crypto.randomBytes(32).toString('hex');
    db.players[playerId] = {
      name, keyHash: sha256(key), region: cleanRegion(body.region), regionLocked: true,
      best: 0, bestLen: 0, bestAt: 0, games: 0, createdAt: Date.now(), achievements: {},
    };
    db.names[lower] = playerId;
    saveDb();
    return send(res, 200, { playerId, key, name });
  }

  // ¿Nombre disponible? (para avisar antes de enviar)
  if (url.pathname === '/api/check-name') {
    if (!rateLimit(ip, 'chk', 60, 60000)) return send(res, 429, { error: 'Demasiadas peticiones' });
    const name = cleanName(body.name);
    if (!name) return send(res, 200, { ok: false, reason: 'formato' });
    return send(res, 200, { ok: !db.names[name.toLowerCase()] });
  }

  // Perfil del jugador (récord, logros, intentos del reto)
  if (url.pathname === '/api/profile') {
    if (!rateLimit(ip, 'prof', 60, 60000)) return send(res, 429, { error: 'Demasiadas peticiones' });
    const player = authPlayer(body.playerId, body.key);
    if (!player) return send(res, 401, { error: 'Jugador no válido' });
    fixLegacyRegion(player, body.region);
    return send(res, 200, profileOf(body.playerId, player));
  }

  // Iniciar partida
  if (url.pathname === '/api/start') {
    if (!rateLimit(ip, 'start', 40, 60000)) return send(res, 429, { error: 'Demasiadas partidas seguidas' });
    const player = authPlayer(body.playerId, body.key);
    if (!player) return send(res, 401, { error: 'Jugador no válido' });
    fixLegacyRegion(player, body.region);
    let open = 0;
    for (const s of sessions.values()) if (s.playerId === body.playerId) open++;
    if (open >= 3) {
      for (const [id, s] of sessions) if (s.playerId === body.playerId) { sessions.delete(id); break; }
    }
    const mode = body.mode === 'daily' ? 'daily' : 'free';
    let seed, day = null, triesLeft = null;
    if (mode === 'daily') {
      day = dayKey();
      const e = dailyEntry(day, body.playerId, true);
      if (e.tries >= DAILY_TRIES) {
        return send(res, 403, { error: 'Ya usaste tus 3 intentos del reto de hoy. Vuelve mañana.' });
      }
      e.tries++;                          // el intento cuenta aunque abandones
      triesLeft = DAILY_TRIES - e.tries;
      seed = dailySeed(day);
      pruneDaily(); saveDb();
    } else {
      seed = crypto.randomBytes(4).readUInt32BE(0);
    }
    const sessionId = crypto.randomBytes(16).toString('hex');
    sessions.set(sessionId, { playerId: body.playerId, seed, startedAt: Date.now(), mode, day });
    return send(res, 200, { sessionId, seed, mode, day, triesLeft });
  }

  // Terminar partida → el servidor la repite y calcula el puntaje
  if (url.pathname === '/api/finish') {
    if (!rateLimit(ip, 'finish', 40, 60000)) return send(res, 429, { error: 'Demasiadas peticiones' });
    const player = authPlayer(body.playerId, body.key);
    if (!player) return send(res, 401, { error: 'Jugador no válido' });

    const sess = typeof body.sessionId === 'string' ? sessions.get(body.sessionId) : null;
    if (!sess || sess.playerId !== body.playerId) return send(res, 400, { error: 'Sesión inválida o expirada' });
    sessions.delete(body.sessionId); // un solo uso

    const { inputs, ticks } = body;
    if (!Array.isArray(inputs) || inputs.length > MAX_INPUTS) return send(res, 400, { error: 'Movimientos inválidos' });
    for (const it of inputs) {
      if (!Array.isArray(it) || it.length !== 2 || !Number.isInteger(it[0]) || !Number.isInteger(it[1]) ||
          it[0] < 0 || it[0] >= ticks || it[1] < 0 || it[1] > 3) {
        return send(res, 400, { error: 'Movimientos inválidos' });
      }
    }

    const pauses = body.pauses === undefined ? [] : body.pauses;
    if (!Array.isArray(pauses) || pauses.length > MAX_PAUSES) return send(res, 400, { error: 'Pausas inválidas' });
    let prevP = -1;
    for (const t of pauses) {
      if (!Number.isInteger(t) || t < prevP || t < 0 || t > ticks) return send(res, 400, { error: 'Pausas inválidas' });
      prevP = t;
    }

    const r = Core.replay(sess.seed, inputs, ticks);
    if (!r.ok) {
      console.warn(`[rechazado] ${player.name} ip=${ip}: ${r.error}`);
      return send(res, 400, { error: 'Partida no válida' });
    }

    const elapsed = Date.now() - sess.startedAt;
    if (elapsed < r.minDurationMs * SPEED_TOLERANCE) {
      console.warn(`[rechazado] ${player.name} ip=${ip}: demasiado rápida (${elapsed} < ${r.minDurationMs})`);
      return send(res, 400, { error: 'Partida no válida (tiempo)' });
    }
    const pauseSlack = pauses.length * (PAUSE_MAX_MS + RESUME_COUNTDOWN_MS);
    if (elapsed > r.minDurationMs * SLOW_TOLERANCE + SLOW_MARGIN_MS + pauseSlack) {
      console.warn(`[rechazado] ${player.name} ip=${ip}: demasiado lenta (${elapsed} > ${r.minDurationMs})`);
      return send(res, 400, { error: 'Partida no válida (tiempo)' });
    }

    player.games++;
    const prevBest = player.best;
    let record = false;
    if (r.score > player.best) {
      player.best = r.score; player.bestLen = r.length; player.bestAt = Date.now(); record = true;
    }

    // Reto del día
    let daily = null;
    if (sess.mode === 'daily') {
      const e = dailyEntry(sess.day, body.playerId, true);
      const dailyRecord = r.score > e.best;
      if (dailyRecord) { e.best = r.score; e.len = r.length; e.at = Date.now(); }
      daily = { day: sess.day, best: e.best, record: dailyRecord && r.score > 0,
        rank: dailyRank(sess.day, body.playerId), triesLeft: DAILY_TRIES - e.tries };
    }

    // Logros (con los datos que el servidor mismo calculó)
    const g = { score: r.score, length: r.length, eaten: r.eaten, golds: r.golds, powers: r.powers || 0,
      ms: r.minDurationMs, pauses: pauses.length, mode: sess.mode,
      maxSpeed: Core.CONFIG.BASE_MS / Core.baseTickMs(r.eaten) };
    const newAch = Meta.newAchievements(g, player);
    const now = Date.now();
    for (const id of newAch) player.achievements[id] = now;

    saveDb();
    return send(res, 200, {
      mode: sess.mode, score: r.score, length: r.length, eaten: r.eaten, golds: r.golds, powers: r.powers || 0,
      ticks, best: player.best, record, prevBest, daily, newAchievements: newAch,
      rankGlobal: player.best > 0 ? rankOf(player) : null,
      rankRegional: player.best > 0 && player.region !== 'XX' ? rankOf(player, player.region) : null,
    });
  }

  return send(res, 404, { error: 'No encontrado' });
}

// ---------- Archivos estáticos ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

function serveStatic(req, res, url) {
  let file;
  if (url.pathname === '/snake-core.js') file = path.join(__dirname, 'shared', 'snake-core.js');
  else if (url.pathname === '/meta.js') file = path.join(__dirname, 'shared', 'meta.js');
  else {
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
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
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  try { if (dirty && db) await store.save(db); } catch (e) { console.error(e.message); }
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
  try {
    initDb(await store.load());
  } catch (e) {
    console.error(`No se pudo abrir la base de datos (${store.name}): ${e.message}`);
    process.exit(1);
  }
  server.listen(PORT, () => console.log(`🐍 SERPENTINA lista en http://localhost:${PORT} (datos en ${store.name})`));
})();
