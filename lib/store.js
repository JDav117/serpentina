/*
 * store.js — Dónde se guardan los datos de Serpentina.
 *
 *  - En internet (variable MONGODB_URI): MongoDB con colecciones reales
 *      jugadores  → cuenta, país fijo, récords por modo, logros, código de recuperación
 *      partidas   → historial de partidas verificadas
 *      retos      → reto del día (un documento por jugador y día)
 *      meta       → configuración (secreto de la semilla del reto)
 *    Los rankings se calculan con consultas aggregate ($match, $sort, $limit, $project).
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

const MODES = ['comp', 'libre'];
const MAX_KEYS = 5;              // equipos con sesión abierta a la vez
const MAX_FILE_GAMES = 3000;     // en el archivo local guardamos solo las últimas partidas

const emptyBest = () => ({ comp: { score: 0, len: 0, at: 0 }, libre: { score: 0, len: 0, at: 0 } });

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
  const scoreOf = (p, mode) => p.best[mode];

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
      if (!p || score <= p.best[mode].score) return false;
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
      const r = await jugadores.updateOne({ _id: id, [`best.${mode}.score`]: { $lt: score } },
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
      const mine = player && player.best && player.best[mode];
      if (!mine || mine.score <= 0) return { total, rank: null };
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

module.exports = { createStore, convertLegacy, emptyBest, MODES };
