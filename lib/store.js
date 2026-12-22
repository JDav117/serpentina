/*
 * store.js — Dónde se guardan los datos de Serpentina.
 *
 *  - En internet (variable MONGODB_URI): MongoDB con colecciones reales
 *      jugadores  → cuenta, país fijo, récords por modo, logros, código de recuperación
 *      partidas   → historial de partidas verificadas
 *      retos      → reto del día (un documento por jugador y día)
 *      meta       → configuración (secreto de la semilla del reto)
 *      semanas    → mejor puntaje competitivo de cada jugador en cada semana
 *      clanes, solicitudes → clanes y pedidos de entrada
 *      amigos, desafios    → amistades y retos entre amigos
 *      auditoria  → registro de lo que se hace en el panel de administración
 *      misiones   → las 3 misiones de cada jugador cada día
 *      temporadas → puntos de cada jugador en la temporada del mes
 *      repeticiones → movimientos de la mejor partida de cada jugador (para verla otra vez)
 *    Los rankings y estadísticas usan aggregate ($match, $group, $sort, $limit, $project, $lookup).
 *
 *  - En tu PC: un archivo data/db.json con la misma forma, sin instalar nada.
 *
 *  Las dos versiones tienen exactamente las mismas funciones, así el servidor
 *  no sabe (ni le importa) dónde se guardan las cosas.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MODES = ['comp', 'libre', 'tiempo'];
const MAX_KEYS = 5;              // equipos con sesión abierta a la vez
const MAX_FILE_GAMES = 3000;     // en el archivo local guardamos solo las últimas partidas

const NO_BEST = Object.freeze({ score: 0, len: 0, at: 0 });
const emptyBest = () => ({ comp: { score: 0, len: 0, at: 0 }, libre: { score: 0, len: 0, at: 0 }, tiempo: { score: 0, len: 0, at: 0 } });
// Récord de un modo (los jugadores de antes no tienen el modo contrarreloj)
const bestOf = (p, mode) => (p && p.best && p.best[mode]) || NO_BEST;

// ---------- Datos de la versión anterior (todo en un solo objeto) ----------
function convertLegacy(old) {
  const players = [], daily = [];
  for (const [id, p] of Object.entries(old.players || {})) {
    const best = emptyBest();
    if (typeof p.best === 'number' && p.best > 0) best.comp = { score: p.best, len: p.bestLen || 0, at: p.bestAt || 0 };
    players.push({
      _id: id, name: p.name, nameLower: String(p.name).toLowerCase(),
      keyHashes: p.keyHash ? [p.keyHash] : [], recovery: null,
      region: p.region || 'XX', regionLocked: !!p.regionLocked,
      createdAt: p.createdAt || Date.now(), games: p.games || 0,
      achievements: p.achievements || {}, best,
    });
  }
  const byId = Object.fromEntries(players.map((p) => [p._id, p]));
  for (const [day, entries] of Object.entries(old.daily || {})) {
    for (const [pid, e] of Object.entries(entries)) {
      const pl = byId[pid];
      if (!pl) continue;
      daily.push({ _id: `${day}:${pid}`, day, pid, name: pl.name, region: pl.region,
        best: e.best || 0, len: e.len || 0, at: e.at || 0, tries: e.tries || 0 });
    }
  }
  return { players, daily, secret: old.meta && old.meta.secret };
}

const better = (a, b) => b.score - a.score || a.at - b.at; // para ordenar rankings

// ---------- Mini-consultas estilo MongoDB para el archivo local ----------
// Así el servidor escribe una sola vez las consultas ({ campo: valor, $or, $in, $gt... })
// y funcionan igual con db.json y con MongoDB.
const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
const getPath = (o, p) => p.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
function setPath(o, p, v) {
  const ks = p.split('.'); let x = o;
  for (let i = 0; i < ks.length - 1; i++) { if (x[ks[i]] == null || typeof x[ks[i]] !== 'object') x[ks[i]] = {}; x = x[ks[i]]; }
  x[ks[ks.length - 1]] = v;
}
function unsetPath(o, p) {
  const ks = p.split('.'); const parent = ks.length > 1 ? getPath(o, ks.slice(0, -1).join('.')) : o;
  if (parent && typeof parent === 'object') delete parent[ks[ks.length - 1]];
}
const same = (a, b) => (a == null && b == null) || JSON.stringify(a) === JSON.stringify(b);
const eqv = (v, x) => (Array.isArray(v) && !Array.isArray(x) ? v.some((e) => same(e, x)) : same(v, x));
function matchCond(v, cond) {
  if (cond && typeof cond === 'object' && !Array.isArray(cond) && Object.keys(cond).some((k) => k[0] === '$')) {
    for (const [op, x] of Object.entries(cond)) {
      if (op === '$in') { if (!x.some((y) => eqv(v, y))) return false; }
      else if (op === '$nin') { if (x.some((y) => eqv(v, y))) return false; }
      else if (op === '$ne') { if (eqv(v, x)) return false; }
      else if (op === '$gt') { if (!(v != null && v > x)) return false; }
      else if (op === '$gte') { if (!(v != null && v >= x)) return false; }
      else if (op === '$lt') { if (!(v != null && v < x)) return false; }
      else if (op === '$lte') { if (!(v != null && v <= x)) return false; }
      else if (op === '$exists') { if ((v !== undefined) !== !!x) return false; }
      else if (op === '$regex') { if (typeof v !== 'string' || !new RegExp(x, cond.$options || '').test(v)) return false; }
      else if (op !== '$options') throw new Error('Consulta no soportada: ' + op);
    }
    return true;
  }
  return eqv(v, cond);
}
function matches(doc, filter = {}) {
  for (const [k, c] of Object.entries(filter)) {
    if (k === '$or') { if (!c.some((f) => matches(doc, f))) return false; }
    else if (k === '$and') { if (!c.every((f) => matches(doc, f))) return false; }
    else if (!matchCond(getPath(doc, k), c)) return false;
  }
  return true;
}
function applyOps(doc, ops, inserting) {
  for (const [op, fields] of Object.entries(ops)) {
    for (const [k, v] of Object.entries(fields)) {
      if (op === '$set') setPath(doc, k, clone(v));
      else if (op === '$setOnInsert') { if (inserting) setPath(doc, k, clone(v)); }
      else if (op === '$inc') setPath(doc, k, (getPath(doc, k) || 0) + v);
      else if (op === '$unset') unsetPath(doc, k);
      else throw new Error('Cambio no soportado: ' + op);
    }
  }
}
function sortDocs(arr, sort) {
  if (!sort) return arr;
  const keys = Object.entries(sort);
  return arr.sort((a, b) => {
    for (const [k, dir] of keys) {
      const x = getPath(a, k), y = getPath(b, k);
      if (same(x, y)) continue;
      if (x == null) return -dir; if (y == null) return dir;
      return (x < y ? -1 : 1) * dir;
    }
    return 0;
  });
}
// Una "colección" sobre un objeto { _id: doc } del archivo
function fileCol(getMap, save, uniques = []) {
  const all = () => Object.values(getMap());
  const dup = (doc, ignore) => uniques.some((u) => getPath(doc, u) != null &&
    all().some((d) => d !== ignore && same(getPath(d, u), getPath(doc, u))));
  return {
    async get(id) { return clone(getMap()[id] || null); },
    async findOne(filter) { return clone(all().find((d) => matches(d, filter)) || null); },
    async find(filter = {}, { sort, skip = 0, limit } = {}) {
      const r = sortDocs(all().filter((d) => matches(d, filter)), sort).slice(skip);
      return clone(limit ? r.slice(0, limit) : r);
    },
    async count(filter = {}) { return all().filter((d) => matches(d, filter)).length; },
    async insert(doc) {
      const m = getMap();
      if (m[doc._id] || dup(doc)) return false;
      m[doc._id] = clone(doc); save(); return true;
    },
    // Cambia el primer documento que cumpla el filtro. Devuelve true si lo encontró (o lo creó con upsert).
    async update(filter, ops, { upsert = false } = {}) {
      const m = getMap();
      const d = all().find((x) => matches(x, filter));
      if (d) {
        const nd = clone(d); applyOps(nd, ops, false);
        if (dup(nd, d)) return false;
        m[d._id] = nd; save(); return true;
      }
      if (!upsert) return false;
      const nd = {};
      for (const [k, v] of Object.entries(filter)) if (k[0] !== '$' && (v === null || typeof v !== 'object')) setPath(nd, k, v);
      applyOps(nd, ops, true);
      if (nd._id == null || m[nd._id] || dup(nd)) return false;
      m[nd._id] = nd; save(); return true;
    },
    async updateMany(filter, ops) {
      const m = getMap(); let n = 0;
      for (const d of all().filter((x) => matches(x, filter))) { const nd = clone(d); applyOps(nd, ops, false); m[d._id] = nd; n++; }
      if (n) save();
      return n;
    },
    async remove(filter) {
      const d = all().find((x) => matches(x, filter));
      if (!d) return false;
      delete getMap()[d._id]; save(); return true;
    },
    async removeMany(filter) {
      const m = getMap(); let n = 0;
      for (const d of all().filter((x) => matches(x, filter))) { delete m[d._id]; n++; }
      if (n) save();
      return n;
    },
  };
}
function mongoCol(c) {
  return {
    async get(id) { return c.findOne({ _id: id }); },
    async findOne(filter) { return c.findOne(filter); },
    async find(filter = {}, { sort, skip = 0, limit } = {}) {
      let q = c.find(filter);
      if (sort) q = q.sort(sort);
      if (skip) q = q.skip(skip);
      if (limit) q = q.limit(limit);
      return q.toArray();
    },
    async count(filter = {}) { return c.countDocuments(filter); },
    async insert(doc) {
      try { await c.insertOne(doc); return true; }
      catch (e) { if (e.code === 11000) return false; throw e; }
    },
    async update(filter, ops, { upsert = false } = {}) {
      try { const r = await c.updateOne(filter, ops, { upsert }); return r.matchedCount > 0 || !!r.upsertedId; }
      catch (e) { if (e.code === 11000) return false; throw e; }
    },
    async updateMany(filter, ops) { return (await c.updateMany(filter, ops)).modifiedCount; },
    async remove(filter) { return (await c.deleteOne(filter)).deletedCount === 1; },
    async removeMany(filter) { return (await c.deleteMany(filter)).deletedCount; },
  };
}
// Colecciones nuevas y sus campos únicos
const EXTRA_COLS = { semanas: [], clanes: ['nameLower'], solicitudes: [], amigos: [], desafios: [], auditoria: [], misiones: [], temporadas: [], repeticiones: [] };
const dayStr = (t) => new Date(t - 5 * 3600000).toISOString().slice(0, 10);   // día en hora de Colombia

// ======================================================================
//  Archivo local (data/db.json)
// ======================================================================
function fileStore(dataFile) {
  let data = null;
  let saveTimer = null, saving = false, dirty = false;

  function save() {
    dirty = true;
    if (saveTimer || saving) return;
    saveTimer = setTimeout(flush, 400);
  }
  async function flush() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    if (!dirty || saving) return;
    saving = true; dirty = false;
    try {
      const tmp = dataFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(data));
      fs.renameSync(tmp, dataFile);
    } catch (e) { console.error('No se pudo guardar:', e.message); dirty = true; }
    saving = false;
    if (dirty) save();
  }
  const playersArr = () => Object.values(data.players);
  const cols = {};
  const scoreOf = (p, mode) => bestOf(p, mode);

  return {
    name: 'archivo data/db.json',
    async init() {
      fs.mkdirSync(path.dirname(dataFile), { recursive: true });
      let loaded = null;
      try { loaded = JSON.parse(fs.readFileSync(dataFile, 'utf8')); } catch { /* nuevo */ }
      if (loaded && loaded.version === 2) {
        data = loaded;
      } else {
        data = { version: 2, players: {}, daily: {}, games: [], meta: {} };
        if (loaded) {                                  // migrar la versión anterior
          const c = convertLegacy(loaded);
          for (const p of c.players) data.players[p._id] = p;
          for (const e of c.daily) data.daily[e._id] = e;
          if (c.secret) data.meta.secret = c.secret;
          console.log(`Datos migrados: ${c.players.length} jugadores`);
        }
      }
      if (!data.meta.secret) data.meta.secret = crypto.randomBytes(32).toString('hex');
      data.cols = data.cols || {};
      for (const n of Object.keys(EXTRA_COLS)) data.cols[n] = data.cols[n] || {};
      save();
    },
    // Colección genérica (misma forma de consultas que MongoDB)
    col(name) {
      if (!cols[name]) {
        const getMap = name === 'jugadores' ? () => data.players : name === 'retos' ? () => data.daily : () => data.cols[name];
        cols[name] = fileCol(getMap, save, name === 'jugadores' ? ['nameLower'] : (EXTRA_COLS[name] || []));
      }
      return cols[name];
    },
    async addAudit(entry) {
      const id = crypto.randomBytes(8).toString('hex');
      data.cols.auditoria[id] = { _id: id, ...entry };
      const all = Object.values(data.cols.auditoria);
      if (all.length > 500) for (const e of sortDocs(all, { at: 1 }).slice(0, all.length - 500)) delete data.cols.auditoria[e._id];
      save();
    },
    // Puntos de clan de la semana = suma del mejor puntaje semanal de sus miembros
    async clanRanking(week) {
      const byClan = new Map();
      for (const e of Object.values(data.cols.semanas)) {
        if (e.week !== week || !e.clan || !(e.best > 0)) continue;
        const g = byClan.get(e.clan) || { id: e.clan, points: 0, players: 0 };
        g.points += e.best; g.players++; byClan.set(e.clan, g);
      }
      return [...byClan.values()]
        .filter((g) => data.cols.clanes[g.id])
        .sort((a, b) => b.points - a.points || (a.id < b.id ? -1 : 1))
        .map((g) => { const c = data.cols.clanes[g.id];
          return { ...g, name: c.name, emblem: c.emblem, region: c.region, members: c.members }; });
    },
    // Estadísticas para el panel de administración
    async adminStats(now) {
      const d1 = now - 86400000, d7 = now - 7 * 86400000;
      const players = playersArr(), games = data.games;
      const countries = new Map();
      for (const p of players) countries.set(p.region || 'XX', (countries.get(p.region || 'XX') || 0) + 1);
      const win = (from) => { const g = games.filter((x) => x.at >= from); return { n: g.length, players: new Set(g.map((x) => x.pid)).size }; };
      const byMode = {};
      for (const g of games) byMode[g.mode] = (byMode[g.mode] || 0) + 1;
      const perDay = new Map();
      for (const g of games) {
        if (g.at < now - 14 * 86400000) continue;
        const d = dayStr(g.at); const e = perDay.get(d) || { day: d, games: 0, set: new Set() };
        e.games++; e.set.add(g.pid); perDay.set(d, e);
      }
      const comp = games.filter((g) => g.mode === 'comp');
      return {
        players: { total: players.length, new24h: players.filter((p) => p.createdAt >= d1).length,
          new7d: players.filter((p) => p.createdAt >= d7).length, withRecovery: players.filter((p) => p.recovery).length },
        games: { total: games.length, last24h: win(d1), last7d: win(d7), byMode,
          perDay: [...perDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1)).map((e) => ({ day: e.day, games: e.games, players: e.set.size })),
          compAvg: comp.length ? Math.round(comp.reduce((a, g) => a + g.score, 0) / comp.length) : 0 },
        countries: [...countries].map(([region, n]) => ({ region, players: n }))
          .sort((a, b) => b.players - a.players || (a.region < b.region ? -1 : 1)).slice(0, 12),
        clans: Object.keys(data.cols.clanes).length,
        dailyToday: Object.values(data.daily).filter((e) => e.day === dayStr(now) && e.tries > 0).length,
        note: 'En el archivo local solo se guardan las últimas ' + MAX_FILE_GAMES + ' partidas.',
      };
    },
    async deletePlayerData(pid) {
      delete data.players[pid];
      for (const [id, e] of Object.entries(data.daily)) if (e.pid === pid) delete data.daily[id];
      for (const c of ['semanas', 'solicitudes', 'misiones', 'temporadas', 'repeticiones']) for (const [id, e] of Object.entries(data.cols[c])) if (e.pid === pid) delete data.cols[c][id];
      for (const [id, e] of Object.entries(data.cols.amigos)) if (e.a === pid || e.b === pid) delete data.cols.amigos[id];
      for (const [id, e] of Object.entries(data.cols.desafios)) if (e.from === pid || e.to === pid) delete data.cols.desafios[id];
      for (const g of data.games) if (g.pid === pid) { g.pid = null; g.name = '(borrado)'; }
      save();
    },
    async getSecret() { return data.meta.secret; },

    async getPlayer(id) { return data.players[id] || null; },
    async getPlayerByName(name) {
      const low = String(name).toLowerCase();
      return playersArr().find((p) => p.nameLower === low) || null;
    },
    async createPlayer(doc) {
      if (await this.getPlayerByName(doc.name)) return false;
      data.players[doc._id] = doc; save();
      return true;
    },
    async updatePlayer(id, set = {}, inc = {}) {
      const p = data.players[id]; if (!p) return;
      Object.assign(p, set);
      for (const [k, v] of Object.entries(inc)) p[k] = (p[k] || 0) + v;
      save();
    },
    async setBestIfHigher(id, mode, score, len, at) {
      const p = data.players[id];
      if (!p || score <= bestOf(p, mode).score) return false;
      p.best[mode] = { score, len, at }; save();
      return true;
    },
    async addAchievements(id, map) {
      const p = data.players[id]; if (!p) return;
      p.achievements = { ...(p.achievements || {}), ...map }; save();
    },
    async addKeyHash(id, hash) {
      const p = data.players[id]; if (!p) return;
      p.keyHashes = [...p.keyHashes, hash].slice(-MAX_KEYS); save();
    },
    async removeKeyHash(id, hash) {
      const p = data.players[id]; if (!p) return;
      p.keyHashes = p.keyHashes.filter((h) => h !== hash); save();
    },
    async addGame(game) {
      data.games.push(game);
      if (data.games.length > MAX_FILE_GAMES) data.games.splice(0, data.games.length - MAX_FILE_GAMES);
      save();
    },

    async ranking(mode, region, limit) {
      return playersArr()
        .filter((p) => scoreOf(p, mode).score > 0 && (!region || p.region === region))
        .sort((a, b) => better(scoreOf(a, mode), scoreOf(b, mode)))
        .slice(0, limit)
        .map((p) => ({ name: p.name, score: scoreOf(p, mode).score, length: scoreOf(p, mode).len, region: p.region }));
    },
    async rankInfo(mode, region, player) {
      const pool = playersArr().filter((p) => scoreOf(p, mode).score > 0 && (!region || p.region === region));
      const mine = player && scoreOf(player, mode);
      if (!mine || mine.score <= 0) return { total: pool.length, rank: null };
      const ahead = pool.filter((p) => better(scoreOf(p, mode), mine) < 0).length;
      return { total: pool.length, rank: ahead + 1 };
    },

    async dailyGet(day, pid) { return data.daily[`${day}:${pid}`] || null; },
    async dailyTry(day, player, max) {
      const id = `${day}:${player._id}`;
      const e = data.daily[id] || (data.daily[id] = { _id: id, day, pid: player._id, name: player.name,
        region: player.region, best: 0, len: 0, at: 0, tries: 0 });
      if (e.tries >= max) return { ok: false, tries: e.tries };
      e.tries++; save();
      return { ok: true, tries: e.tries };
    },
    async dailySetBestIfHigher(day, pid, score, len, at) {
      const e = data.daily[`${day}:${pid}`];
      if (!e || score <= e.best) return false;
      Object.assign(e, { best: score, len, at }); save();
      return true;
    },
    async dailyRanking(day, region, limit) {
      return Object.values(data.daily)
        .filter((e) => e.day === day && e.best > 0 && (!region || e.region === region))
        .sort((a, b) => better({ score: a.best, at: a.at }, { score: b.best, at: b.at }))
        .slice(0, limit)
        .map((e) => ({ name: e.name, score: e.best, length: e.len, region: e.region }));
    },
    async dailyRankInfo(day, region, entry) {
      const pool = Object.values(data.daily).filter((e) => e.day === day && e.best > 0 && (!region || e.region === region));
      if (!entry || entry.best <= 0) return { total: pool.length, rank: null };
      const mine = { score: entry.best, at: entry.at };
      const ahead = pool.filter((e) => better({ score: e.best, at: e.at }, mine) < 0).length;
      return { total: pool.length, rank: ahead + 1 };
    },
    async pruneDaily(keepDays) {
      const keep = new Set(keepDays);
      for (const [id, e] of Object.entries(data.daily)) if (!keep.has(e.day)) delete data.daily[id];
      save();
    },

    flush,
    async close() { await flush(); },
  };
}

// ======================================================================
//  MongoDB (colecciones reales + aggregate)
// ======================================================================
function mongoStore(uri, dbName, options = {}) {
  const { MongoClient } = options.driver || require('mongodb'); // solo se necesita en internet
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
  let db, jugadores, partidas, retos, meta;
  let secret = null;
  const cols = {};

  const docOf = (r) => (r && typeof r === 'object' && 'value' in r && 'ok' in r ? r.value : r); // driver viejo/nuevo
  const rankFilter = (field, atField, region, score, at) => ({
    ...(region ? { region } : {}),
    $or: [{ [field]: { $gt: score } }, { [field]: score, [atField]: { $lt: at } }],
  });

  return {
    name: 'MongoDB Atlas (colecciones)',
    async init() {
      await client.connect();
      db = client.db(dbName);
      jugadores = db.collection('jugadores');
      partidas = db.collection('partidas');
      retos = db.collection('retos');
      meta = db.collection('meta');

      await jugadores.createIndex({ nameLower: 1 }, { unique: true });
      for (const m of MODES) {
        await jugadores.createIndex({ [`best.${m}.score`]: -1, [`best.${m}.at`]: 1 });
        await jugadores.createIndex({ region: 1, [`best.${m}.score`]: -1, [`best.${m}.at`]: 1 });
      }
      await retos.createIndex({ day: 1, best: -1, at: 1 });
      await retos.createIndex({ day: 1, region: 1, best: -1, at: 1 });
      await partidas.createIndex({ pid: 1, at: -1 });
      await partidas.createIndex({ mode: 1, at: -1 });
      await partidas.createIndex({ at: -1 });
      // Colecciones nuevas (Fase 2)
      const c = (n) => db.collection(n);
      await c('semanas').createIndex({ week: 1, best: -1, at: 1 });
      await c('semanas').createIndex({ week: 1, region: 1, best: -1, at: 1 });
      await c('semanas').createIndex({ week: 1, clan: 1 });
      await c('clanes').createIndex({ nameLower: 1 }, { unique: true });
      await c('clanes').createIndex({ region: 1, members: -1 });
      await c('solicitudes').createIndex({ clanId: 1, at: 1 });
      await c('solicitudes').createIndex({ pid: 1 });
      await c('amigos').createIndex({ a: 1 });
      await c('amigos').createIndex({ b: 1 });
      await c('desafios').createIndex({ from: 1, createdAt: -1 });
      await c('desafios').createIndex({ to: 1, createdAt: -1 });
      await c('auditoria').createIndex({ at: -1 });
      await jugadores.createIndex({ 'clan.id': 1 });
      // Fase 3
      await c('misiones').createIndex({ day: 1 });
      await c('temporadas').createIndex({ season: 1, points: -1, at: 1 });
      await c('repeticiones').createIndex({ pid: 1 });

      // Migración: si no hay jugadores pero existe el documento "estado" de la versión anterior
      if ((await jugadores.countDocuments({}, { limit: 1 })) === 0) {
        const estado = await db.collection('estado').findOne({ _id: 'main' });
        if (estado && estado.json && !estado.migratedAt) {
          const c = convertLegacy(JSON.parse(estado.json));
          if (c.players.length) await jugadores.insertMany(c.players, { ordered: false });
          if (c.daily.length) await retos.insertMany(c.daily, { ordered: false });
          if (c.secret) await meta.updateOne({ _id: 'config' }, { $setOnInsert: { secret: c.secret } }, { upsert: true });
          await db.collection('estado').updateOne({ _id: 'main' }, { $set: { migratedAt: new Date() } });
          console.log(`Datos migrados a colecciones: ${c.players.length} jugadores, ${c.daily.length} retos`);
        }
      }
      await meta.updateOne({ _id: 'config' },
        { $setOnInsert: { secret: crypto.randomBytes(32).toString('hex') } }, { upsert: true });
      secret = (await meta.findOne({ _id: 'config' })).secret;
    },
    async getSecret() { return secret; },
    col(name) { return cols[name] || (cols[name] = mongoCol(db.collection(name))); },
    async addAudit(entry) {
      const c = db.collection('auditoria');
      await c.insertOne({ _id: crypto.randomBytes(8).toString('hex'), ...entry });
      await c.deleteMany({ at: { $lt: Date.now() - 180 * 86400000 } });   // se guarda 6 meses
    },
    // Puntos de clan de la semana con aggregate + $lookup
    async clanRanking(week) {
      return db.collection('semanas').aggregate([
        { $match: { week, clan: { $ne: null }, best: { $gt: 0 } } },
        { $group: { _id: '$clan', points: { $sum: '$best' }, players: { $sum: 1 } } },
        { $sort: { points: -1, _id: 1 } },
        { $lookup: { from: 'clanes', localField: '_id', foreignField: '_id', as: 'c' } },
        { $unwind: '$c' },
        { $project: { _id: 0, id: '$_id', points: 1, players: 1, name: '$c.name', emblem: '$c.emblem',
          region: '$c.region', members: '$c.members' } },
      ]).toArray();
    },
    async adminStats(now) {
      const d1 = now - 86400000, d7 = now - 7 * 86400000, d14 = now - 14 * 86400000;
      const n = (arr) => (arr && arr[0] ? arr[0].n : 0);
      const [pl] = await jugadores.aggregate([{ $facet: {
        total: [{ $count: 'n' }],
        new24h: [{ $match: { createdAt: { $gte: d1 } } }, { $count: 'n' }],
        new7d: [{ $match: { createdAt: { $gte: d7 } } }, { $count: 'n' }],
        withRecovery: [{ $match: { recovery: { $ne: null } } }, { $count: 'n' }],
        countries: [{ $group: { _id: '$region', players: { $sum: 1 } } }, { $sort: { players: -1, _id: 1 } }, { $limit: 12 }],
      } }]).toArray();
      const win = (from) => [{ $match: { at: { $gte: from } } },
        { $group: { _id: null, n: { $sum: 1 }, players: { $addToSet: '$pid' } } },
        { $project: { _id: 0, n: 1, players: { $size: '$players' } } }];
      const [ga] = await partidas.aggregate([{ $facet: {
        total: [{ $count: 'n' }],
        byMode: [{ $group: { _id: '$mode', n: { $sum: 1 } } }],
        last24h: win(d1), last7d: win(d7),
        perDay: [{ $match: { at: { $gte: d14 } } },
          { $group: { _id: { $floor: { $divide: [{ $subtract: ['$at', 18000000] }, 86400000] } },
            games: { $sum: 1 }, players: { $addToSet: '$pid' } } },
          { $project: { games: 1, players: { $size: '$players' } } }, { $sort: { _id: 1 } }],
        compAvg: [{ $match: { mode: 'comp' } }, { $group: { _id: null, avg: { $avg: '$score' } } }],
      } }]).toArray();
      const w = (a) => (a && a[0] ? { n: a[0].n, players: a[0].players } : { n: 0, players: 0 });
      return {
        players: { total: n(pl.total), new24h: n(pl.new24h), new7d: n(pl.new7d), withRecovery: n(pl.withRecovery) },
        games: { total: n(ga.total), last24h: w(ga.last24h), last7d: w(ga.last7d),
          byMode: Object.fromEntries(ga.byMode.map((x) => [x._id, x.n])),
          perDay: ga.perDay.map((x) => ({ day: new Date(x._id * 86400000).toISOString().slice(0, 10), games: x.games, players: x.players })),
          compAvg: ga.compAvg[0] ? Math.round(ga.compAvg[0].avg) : 0 },
        countries: pl.countries.map((x) => ({ region: x._id || 'XX', players: x.players })),
        clans: await db.collection('clanes').countDocuments({}),
        dailyToday: await retos.countDocuments({ day: dayStr(now), tries: { $gt: 0 } }),
      };
    },
    async deletePlayerData(pid) {
      await jugadores.deleteOne({ _id: pid });
      await retos.deleteMany({ pid });
      await db.collection('semanas').deleteMany({ pid });
      await db.collection('solicitudes').deleteMany({ pid });
      await db.collection('misiones').deleteMany({ pid });
      await db.collection('temporadas').deleteMany({ pid });
      await db.collection('repeticiones').deleteMany({ pid });
      await db.collection('amigos').deleteMany({ $or: [{ a: pid }, { b: pid }] });
      await db.collection('desafios').deleteMany({ $or: [{ from: pid }, { to: pid }] });
      await partidas.updateMany({ pid }, { $set: { pid: null, name: '(borrado)' } });
    },

    async getPlayer(id) { return jugadores.findOne({ _id: id }); },
    async getPlayerByName(name) { return jugadores.findOne({ nameLower: String(name).toLowerCase() }); },
    async createPlayer(doc) {
      try { await jugadores.insertOne(doc); return true; }
      catch (e) { if (e.code === 11000) return false; throw e; }   // nombre repetido (índice único)
    },
    async updatePlayer(id, set = {}, inc = {}) {
      const upd = {};
      if (Object.keys(set).length) upd.$set = set;
      if (Object.keys(inc).length) upd.$inc = inc;
      if (Object.keys(upd).length) await jugadores.updateOne({ _id: id }, upd);
    },
    async setBestIfHigher(id, mode, score, len, at) {
      const r = await jugadores.updateOne({ _id: id, $or: [{ [`best.${mode}.score`]: { $lt: score } }, { [`best.${mode}.score`]: { $exists: false } }] },
        { $set: { [`best.${mode}`]: { score, len, at } } });
      return r.modifiedCount === 1;
    },
    async addAchievements(id, map) {
      const set = {};
      for (const [k, v] of Object.entries(map)) set[`achievements.${k}`] = v;
      if (Object.keys(set).length) await jugadores.updateOne({ _id: id }, { $set: set });
    },
    async addKeyHash(id, hash) {
      await jugadores.updateOne({ _id: id }, { $push: { keyHashes: { $each: [hash], $slice: -MAX_KEYS } } });
    },
    async removeKeyHash(id, hash) {
      await jugadores.updateOne({ _id: id }, { $pull: { keyHashes: hash } });
    },
    async addGame(game) { await partidas.insertOne(game); },

    // Ranking con aggregate
    async ranking(mode, region, limit) {
      const score = `best.${mode}.score`, at = `best.${mode}.at`;
      return jugadores.aggregate([
        { $match: { [score]: { $gt: 0 }, ...(region ? { region } : {}) } },
        { $sort: { [score]: -1, [at]: 1 } },
        { $limit: limit },
        { $project: { _id: 0, name: 1, region: 1, score: `$${score}`, length: `$best.${mode}.len` } },
      ]).toArray();
    },
    async rankInfo(mode, region, player) {
      const score = `best.${mode}.score`, at = `best.${mode}.at`;
      const total = await jugadores.countDocuments({ [score]: { $gt: 0 }, ...(region ? { region } : {}) });
      const mine = bestOf(player, mode);
      if (mine.score <= 0) return { total, rank: null };
      const ahead = await jugadores.countDocuments(rankFilter(score, at, region, mine.score, mine.at));
      return { total, rank: ahead + 1 };
    },

    async dailyGet(day, pid) { return retos.findOne({ _id: `${day}:${pid}` }); },
    // Suma un intento de forma atómica; si ya tiene el máximo, no hace nada
    async dailyTry(day, player, max) {
      const id = `${day}:${player._id}`;
      try {
        const r = docOf(await retos.findOneAndUpdate(
          { _id: id, tries: { $lt: max } },
          { $inc: { tries: 1 }, $setOnInsert: { day, pid: player._id, name: player.name, region: player.region, best: 0, len: 0, at: 0 } },
          { upsert: true, returnDocument: 'after' }));
        return { ok: true, tries: r.tries };
      } catch (e) {
        if (e.code === 11000) { const cur = await retos.findOne({ _id: id }); return { ok: false, tries: cur ? cur.tries : max }; }
        throw e;
      }
    },
    async dailySetBestIfHigher(day, pid, score, len, at) {
      const r = await retos.updateOne({ _id: `${day}:${pid}`, best: { $lt: score } }, { $set: { best: score, len, at } });
      return r.modifiedCount === 1;
    },
    async dailyRanking(day, region, limit) {
      return retos.aggregate([
        { $match: { day, best: { $gt: 0 }, ...(region ? { region } : {}) } },
        { $sort: { best: -1, at: 1 } },
        { $limit: limit },
        { $project: { _id: 0, name: 1, region: 1, score: '$best', length: '$len' } },
      ]).toArray();
    },
    async dailyRankInfo(day, region, entry) {
      const total = await retos.countDocuments({ day, best: { $gt: 0 }, ...(region ? { region } : {}) });
      if (!entry || entry.best <= 0) return { total, rank: null };
      const ahead = await retos.countDocuments({ day, ...rankFilter('best', 'at', region, entry.best, entry.at) });
      return { total, rank: ahead + 1 };
    },
    async pruneDaily(keepDays) { await retos.deleteMany({ day: { $nin: keepDays } }); },

    async flush() { /* MongoDB guarda cada cambio al momento */ },
    async close() { await client.close(); },
  };
}

function createStore({ mongoUri, dbName, dataFile, driver }) {
  return mongoUri ? mongoStore(mongoUri, dbName || 'serpentina', { driver }) : fileStore(dataFile);
}

module.exports = { createStore, convertLegacy, emptyBest, bestOf, MODES, matches };
