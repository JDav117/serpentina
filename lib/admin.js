/*
 * admin.js — Panel de administración de Serpentina.
 *
 * Para entrar hacen falta DOS cosas:
 *   1. La contraseña ADMIN_PASSWORD (variable de entorno en Render, mínimo 12 caracteres).
 *   2. El código de 6 dígitos de Google Authenticator (secreto ADMIN_TOTP_SECRET, también en Render).
 * Si alguna de las dos variables falta, el panel queda apagado.
 *
 * Protecciones:
 *  - La sesión vive en una cookie HttpOnly + SameSite=Strict (JavaScript no la puede leer).
 *  - Vence tras 20 min sin uso o 8 horas en total. "Cerrar en todos lados" la invalida en todos los equipos.
 *  - 5 intentos fallidos seguidos → bloqueo de 15 minutos (aunque luego pongan la clave correcta).
 *  - No dice si falló la contraseña o el código.
 *  - Un código de 6 dígitos no sirve dos veces.
 *  - Todo queda en la colección "auditoria" (quién, cuándo, desde qué IP, qué hizo).
 */
'use strict';
const crypto = require('crypto');

const IDLE_MS = 20 * 60 * 1000;
const MAX_MS = 8 * 60 * 60 * 1000;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const COOKIE = 'serp_admin';

// ---------- TOTP (RFC 6238, lo que usa Google Authenticator) ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32Decode(s) {
  const clean = String(s).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, val = 0; const out = [];
  for (const ch of clean) {
    val = (val << 5) | B32.indexOf(ch); bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(out);
}
function base32Encode(buf) {
  let bits = 0, val = 0, out = '';
  for (const b of buf) {
    val = (val << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
function totpAt(secretBuf, step) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', secretBuf).update(msg).digest();
  const o = h[h.length - 1] & 0xf;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1000000).padStart(6, '0');
}
// Devuelve el "paso" (bloque de 30 s) del código si es válido (acepta ±30 s de desfase), o null
function checkTotp(secretBuf, code, now = Date.now()) {
  const c = String(code || '').replace(/\D/g, '');
  if (c.length !== 6) return null;
  const step = Math.floor(now / 30000);
  for (const s of [step, step - 1, step + 1]) {
    if (crypto.timingSafeEqual(Buffer.from(totpAt(secretBuf, s)), Buffer.from(c))) return s;
  }
  return null;
}

function createAdmin({ store, send, rateLimit, clientIp, readCookie, hooks }) {
  const PASSWORD = process.env.ADMIN_PASSWORD || '';
  const SECRET = base32Decode(process.env.ADMIN_TOTP_SECRET || '');
  const enabled = PASSWORD.length >= 12 && SECRET.length >= 10;
  if ((process.env.ADMIN_PASSWORD || process.env.ADMIN_TOTP_SECRET) && !enabled) {
    console.warn('Panel admin APAGADO: ADMIN_PASSWORD necesita 12+ caracteres y ADMIN_TOTP_SECRET un secreto base32 válido.');
  }
  const passHash = crypto.createHash('sha256').update(PASSWORD).digest();

  const sessions = new Map();         // huella del token → { createdAt, lastSeen, ip }
  let fails = 0, lockedUntil = 0, lastStep = 0;
  const tokenHash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

  setInterval(() => {
    const now = Date.now();
    for (const [k, s] of sessions) if (now - s.lastSeen > IDLE_MS || now - s.createdAt > MAX_MS) sessions.delete(k);
  }, 60000).unref();

  const audit = (req, action, ok, detail = '') =>
    store.addAudit({ at: Date.now(), ip: clientIp(req), action, ok, detail: String(detail).slice(0, 200) }).catch(() => {});

  function cookieHeader(req, value, maxAge) {
    const https = req.headers['x-forwarded-proto'] === 'https';
    return `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${maxAge}${https ? '; Secure' : ''}`;
  }
  function currentSession(req) {
    const t = readCookie(req, COOKIE);
    if (!t) return null;
    const k = tokenHash(t), s = sessions.get(k), now = Date.now();
    if (!s) return null;
    if (now - s.lastSeen > IDLE_MS || now - s.createdAt > MAX_MS) { sessions.delete(k); return null; }
    s.lastSeen = now;
    return { key: k, ...s };
  }

  // Devuelve true si la ruta era del panel (y ya respondió)
  async function handle(req, res, url, body) {
    if (!url.pathname.startsWith('/api/admin/')) return false;
    const route = url.pathname.slice('/api/admin/'.length);
    const ip = clientIp(req);
    const now = Date.now();

    if (route === 'status') {
      send(res, 200, { enabled, logged: enabled && !!currentSession(req), locked: now < lockedUntil,
        lockedForMs: Math.max(0, lockedUntil - now) });
      return true;
    }
    if (!enabled) { send(res, 503, { error: 'El panel está apagado: falta configurar ADMIN_PASSWORD y ADMIN_TOTP_SECRET en Render.' }); return true; }

    if (route === 'login') {
      if (!rateLimit(ip, 'admin-login', 10, LOCK_MS)) { send(res, 429, { error: 'Demasiados intentos desde esta red. Espera 15 minutos.' }); return true; }
      if (now < lockedUntil) {
        audit(req, 'login_bloqueado', false);
        send(res, 429, { error: `Panel bloqueado por intentos fallidos. Espera ${Math.ceil((lockedUntil - now) / 60000)} min.` });
        return true;
      }
      const given = crypto.createHash('sha256').update(String(body.password || '')).digest();
      const passOk = crypto.timingSafeEqual(given, passHash);
      const step = checkTotp(SECRET, body.code, now);
      const ok = passOk && step !== null && step > lastStep;     // el mismo código no sirve dos veces
      if (!ok) {
        fails++;
        if (fails >= MAX_FAILS) { lockedUntil = now + LOCK_MS; fails = 0; audit(req, 'bloqueo_15_min', false, 'demasiados intentos'); }
        audit(req, 'login_fallido', false);
        send(res, 401, { error: 'La contraseña o el código no son correctos.' });
        return true;
      }
      fails = 0; lastStep = step;
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(tokenHash(token), { createdAt: now, lastSeen: now, ip });
      audit(req, 'login_ok', true);
      send(res, 200, { ok: true, expiresInMs: MAX_MS, idleMs: IDLE_MS }, { 'Set-Cookie': cookieHeader(req, token, MAX_MS / 1000) });
      return true;
    }

    // Todo lo demás exige sesión válida
    const sess = currentSession(req);
    if (!sess) { send(res, 401, { error: 'Tu sesión de administrador venció. Entra de nuevo.' }); return true; }

    if (route === 'logout') {
      sessions.delete(sess.key);
      audit(req, 'logout', true);
      send(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader(req, '', 0) });
      return true;
    }
    if (route === 'logout-all') {
      const n = sessions.size; sessions.clear();
      audit(req, 'logout_todos', true, `${n} sesiones cerradas`);
      send(res, 200, { ok: true, closed: n }, { 'Set-Cookie': cookieHeader(req, '', 0) });
      return true;
    }
    if (route === 'stats') {
      const st = await store.adminStats(now);
      send(res, 200, { ...st, live: hooks.liveInfo(), sessions: { admins: sessions.size } });
      return true;
    }
    if (route === 'audit') {
      send(res, 200, { entries: await store.col('auditoria').find({}, { sort: { at: -1 }, limit: 100 }) });
      return true;
    }
    if (route === 'players') {
      const q = String(body.q || '').toLowerCase().replace(/[^a-z0-9áéíóúñü _-]/g, '').slice(0, 16);
      const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const list = await store.col('jugadores').find(q ? { nameLower: { $regex: esc } } : {},
        { sort: q ? { nameLower: 1 } : { createdAt: -1 }, limit: 30 });
      send(res, 200, { players: list.map(hooks.adminPlayerView) });
      return true;
    }
    if (route.startsWith('player/')) {
      const action = route.slice('player/'.length);
      const p = typeof body.id === 'string' ? await store.getPlayer(body.id) : null;
      if (!p) { send(res, 404, { error: 'Jugador no encontrado' }); return true; }
      const r = await hooks.playerAction(action, p, body);
      audit(req, 'jugador_' + action, !r.error, `${p.name}${r.detail ? ' → ' + r.detail : ''}${r.error ? ' (' + r.error + ')' : ''}`);
      send(res, r.error ? 400 : 200, r.error ? { error: r.error } : { ok: true, player: r.player || null });
      return true;
    }
    if (route === 'clans') {
      const q = String(body.q || '').toLowerCase().slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const list = await store.col('clanes').find(q ? { nameLower: { $regex: q } } : {}, { sort: { members: -1 }, limit: 30 });
      send(res, 200, { clans: list.map((c) => ({ id: c._id, name: c.name, region: c.region, members: c.members, type: c.type, createdAt: c.createdAt })) });
      return true;
    }
    if (route.startsWith('clan/')) {
      const action = route.slice('clan/'.length);
      const c = typeof body.id === 'string' ? await store.col('clanes').get(body.id) : null;
      if (!c) { send(res, 404, { error: 'Clan no encontrado' }); return true; }
      const r = await hooks.clanAction(action, c, body);
      audit(req, 'clan_' + action, !r.error, `${c.name}${r.detail ? ' → ' + r.detail : ''}${r.error ? ' (' + r.error + ')' : ''}`);
      send(res, r.error ? 400 : 200, r.error ? { error: r.error } : { ok: true });
      return true;
    }
    send(res, 404, { error: 'No encontrado' });
    return true;
  }

  return { handle, enabled };
}

module.exports = { createAdmin, totpAt, checkTotp, base32Encode, base32Decode };
