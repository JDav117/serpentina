/*
 * progreso.js — Fase 3: experiencia y nivel, recortes ✂️, misiones diarias, tienda de gorros,
 *               temporadas mensuales y estadísticas.
 *
 * Todo sale de la partida que el servidor YA revisó (puntos, bocados, poderes...), así que no se
 * puede inventar experiencia ni recortes desde el navegador.
 *
 *  jugadores: xp, scraps (recortes), hats { id: fecha }, hat (puesto), stats { ... }
 *  misiones   → { _id:'día:pid', day, pid, list:[{ kind, tier, target, progress, done }], bonus }
 *  temporadas → { _id:'2026-12:pid', season, pid, name, region, points, at, claimed: { '0': fecha, ... } }
 */
'use strict';
const crypto = require('crypto');
const Meta = require('../shared/meta.js');

const OFFSET = 5 * 3600000;                  // Colombia UTC-5
const DAY = 86400000;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// ---------- Experiencia y recortes por partida ----------
const xpForGame = (score) => (score > 0 ? Math.min(300, 10 + Math.floor(score / 15)) : 2);
const scrapsForGame = (score) => (score > 0 ? Math.min(30, Math.max(1, Math.floor(score / 100))) : 0);
const levelReward = (level) => 20 + 5 * level;   // recortes al llegar a ese nivel

// ---------- Misiones ----------
const TIERS = {
  easy:   { xp: 30, scraps: 15, label: 'Fácil' },
  medium: { xp: 50, scraps: 25, label: 'Media' },
  hard:   { xp: 90, scraps: 40, label: 'Difícil' },
};
const BONUS_SCRAPS = 30;                       // por cumplir las 3 del día
const POOL = {
  easy: [['games', 3], ['eat', 40], ['power', 2], ['comp', 2], ['scoresum', 800], ['portal', 1], ['tiempo', 1]],
  medium: [['games', 6], ['eat', 90], ['gold', 3], ['power', 4], ['score1', 400], ['len1', 30], ['daily', 1], ['time1', 90],
    ['combo', 3], ['portal', 3], ['tiempo', 2]],
  hard: [['eat', 160], ['gold', 6], ['power', 7], ['score1', 900], ['len1', 50], ['scoresum', 4000], ['time1', 180],
    ['combo', 5], ['portal', 6]],
};
function missionText(kind, n) {
  return {
    games: `Juega ${n} partidas`, eat: `Come ${n} bocados`, gold: `Come ${n} bocados dorados`,
    power: `Usa ${n} poderes`, comp: `Juega ${n} partidas competitivas`, scoresum: `Suma ${n} puntos hoy`,
    score1: `Haz ${n} puntos en una partida`, len1: `Llega a largo ${n} en una partida`,
    daily: 'Juega el reto del día', time1: `Aguanta ${n} segundos en una partida`,
    combo: `Llega a combo x${n}`, portal: n === 1 ? 'Cruza un portal' : `Cruza ${n} portales`,
    tiempo: n === 1 ? 'Juega un contrarreloj' : `Juega ${n} contrarrelojes`,
  }[kind];
}
// Cuánto avanza una misión con una partida
function advance(m, g) {
  const add = { games: 1, eat: g.eaten, gold: g.golds, power: g.powers, comp: g.mode === 'comp' ? 1 : 0,
    scoresum: g.score, daily: g.mode === 'daily' ? 1 : 0, portal: g.portals || 0, tiempo: g.mode === 'tiempo' ? 1 : 0 }[m.kind];
  if (add !== undefined) return Math.min(m.target, m.progress + add);
  const best = { score1: g.score, len1: g.length, time1: Math.floor(g.ms / 1000), combo: g.maxCombo || 0 }[m.kind];
  return Math.min(m.target, Math.max(m.progress, best || 0));
}

// ---------- Temporadas (un mes, hora de Colombia) ----------
const SEASON_TIERS = [
  { points: 100, scraps: 30 },
  { points: 300, scraps: 50 },
  { points: 600, scraps: 80 },
  { points: 1000, scraps: 100, hat: 'laurel' },
  { points: 1500, scraps: 120 },
  { points: 2000, scraps: 150, hat: 'estrellas' },
];
function seasonKey(t = Date.now()) { return new Date(t - OFFSET).toISOString().slice(0, 7); }
function seasonName(key) { const [y, m] = key.split('-'); return `Temporada de ${MONTHS[Number(m) - 1]} ${y}`; }
function seasonEndsInMs(t = Date.now()) {
  const d = new Date(t - OFFSET);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - (t - OFFSET);
}
function prevSeasons(t, n) {
  const d = new Date(t - OFFSET); const out = [];
  for (let i = 1; i <= n; i++) {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    out.push(x.toISOString().slice(0, 7));
  }
  return out;
}

function createProgress({ store, dayKey }) {
  const jugadores = () => store.col('jugadores');
  const misiones = () => store.col('misiones');
  const temporadas = () => store.col('temporadas');
  const HAT = new Map(Meta.HATS.map((h) => [h.id, h]));
  const SKIN = new Map(Meta.SKINS.map((k) => [k.id, k]));
  const bestMax = (p) => Math.max(...['comp', 'libre', 'tiempo'].map((m) => (p.best && p.best[m] ? p.best[m].score : 0)));

  // ----- misiones del día (las mismas para el jugador todo el día) -----
  async function missionsOf(player, day = dayKey()) {
    const id = `${day}:${player._id}`;
    const have = await misiones().get(id);
    if (have) return have;
    const secret = await store.getSecret();
    const h = crypto.createHmac('sha256', secret).update(`mis:${day}:${player._id}`).digest();
    const used = new Set(); const list = [];
    ['easy', 'medium', 'hard'].forEach((tier, i) => {
      const opts = POOL[tier].filter(([k]) => !used.has(k));
      const [kind, target] = opts[h[i] % opts.length];
      used.add(kind); list.push({ kind, tier, target, progress: 0, done: false });
    });
    const doc = { _id: id, day, pid: player._id, list, bonus: false };
    await misiones().insert(doc);                 // si otra petición la creó primero, se usa esa
    return (await misiones().get(id)) || doc;
  }
  const missionView = (doc) => ({
    day: doc.day,
    list: doc.list.map((m) => ({ ...m, text: missionText(m.kind, m.target), reward: TIERS[m.tier], tierLabel: TIERS[m.tier].label })),
    bonus: doc.bonus, bonusScraps: BONUS_SCRAPS, done: doc.list.filter((m) => m.done).length,
  });

  // ----- temporada -----
  async function seasonEntry(pid, key = seasonKey()) { return temporadas().get(`${key}:${pid}`); }
  async function seasonRankOf(e) {
    if (!e || !(e.points > 0)) return null;
    return 1 + await temporadas().count({ season: e.season, $or: [{ points: { $gt: e.points } }, { points: e.points, at: { $lt: e.at } }] });
  }
  async function seasonHistory(pid, t = Date.now()) {
    const out = [];
    for (const key of prevSeasons(t, 12)) {
      const e = await seasonEntry(pid, key);
      if (!e || !(e.points > 0)) continue;
      const rank = await seasonRankOf(e);
      const total = await temporadas().count({ season: key, points: { $gt: 0 } });
      out.push({ season: key, name: seasonName(key), points: e.points, rank, total,
        medal: rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank <= 10 ? '🏅' : '' });
    }
    return out;
  }

  // ----- resumen para el inicio / perfil -----
  async function summary(player) {
    const li = Meta.levelInfo(player.xp || 0);
    const mis = await missionsOf(player);
    const se = await seasonEntry(player._id);
    return {
      xp: player.xp || 0, ...li, scraps: player.scraps || 0, hat: player.hat || null,
      skin: player.skin || null, skins: Object.keys(player.skins || {}),
      missions: { done: mis.list.filter((m) => m.done).length, total: mis.list.length, nextInMs: msToNextDay() },
      season: { key: seasonKey(), name: seasonName(seasonKey()), points: se ? se.points : 0, endsInMs: seasonEndsInMs() },
    };
  }
  function msToNextDay(t = Date.now()) { const local = t - OFFSET; return DAY - (local % DAY); }

  // ----- al terminar una partida -----
  async function onFinish(player, g, now = Date.now()) {
    const out = { xp: 0, scraps: 0, missions: [], seasonRewards: [], levelUp: null };
    let xp = xpForGame(g.score), scraps = scrapsForGame(g.score);
    out.gameXp = xp; out.gameScraps = scraps;

    // Misiones
    const mis = await missionsOf(player);
    let changed = false;
    for (const m of mis.list) {
      if (m.done) continue;
      const p = advance(m, g);
      if (p !== m.progress) { m.progress = p; changed = true; }
      if (p >= m.target) {
        m.done = true; xp += TIERS[m.tier].xp; scraps += TIERS[m.tier].scraps;
        out.missions.push({ text: missionText(m.kind, m.target), xp: TIERS[m.tier].xp, scraps: TIERS[m.tier].scraps });
      }
    }
    let bonus = false;
    if (!mis.bonus && mis.list.every((m) => m.done)) { mis.bonus = true; bonus = true; scraps += BONUS_SCRAPS; }
    if (changed || bonus) {
      // solo guarda si nadie más la cambió entre medio (dos partidas a la vez)
      const ok = await misiones().update({ _id: mis._id, bonus: bonus ? false : mis.bonus },
        { $set: { list: mis.list, bonus: mis.bonus } });
      if (!ok) { out.missions = []; xp = out.gameXp; scraps = out.gameScraps; bonus = false; }
    }
    out.bonus = bonus ? BONUS_SCRAPS : 0;

    // Nivel
    const before = Meta.levelInfo(player.xp || 0).level;
    const after = Meta.levelInfo((player.xp || 0) + xp).level;
    if (after > before) {
      let gift = 0; for (let L = before + 1; L <= after; L++) gift += levelReward(L);
      scraps += gift; out.levelUp = { level: after, scraps: gift };
    }

    // Temporada: los puntos son la experiencia ganada en el mes
    const key = seasonKey(now);
    const sid = `${key}:${player._id}`;
    if (!(await temporadas().update({ _id: sid }, { $inc: { points: xp }, $set: { name: player.name, region: player.region, at: now } }))) {
      if (!(await temporadas().insert({ _id: sid, season: key, pid: player._id, name: player.name, region: player.region, points: xp, at: now, claimed: {} }))) {
        await temporadas().update({ _id: sid }, { $inc: { points: xp }, $set: { at: now } });
      }
    }
    const se = await temporadas().get(sid);
    const hatsSet = {};
    for (let i = 0; i < SEASON_TIERS.length; i++) {
      const t = SEASON_TIERS[i];
      if (se.points < t.points) break;
      if (await temporadas().update({ _id: sid, [`claimed.${i}`]: { $exists: false } }, { $set: { [`claimed.${i}`]: now } })) {
        scraps += t.scraps;
        if (t.hat && !(player.hats && player.hats[t.hat])) hatsSet[`hats.${t.hat}`] = now;
        out.seasonRewards.push({ points: t.points, scraps: t.scraps, hat: t.hat ? HAT.get(t.hat).name : null });
      }
    }

    // Estadísticas + experiencia + recortes en un solo cambio
    const inc = { xp, scraps, 'stats.games': 1, [`stats.byMode.${g.mode}`]: 1, 'stats.score': g.score, 'stats.eaten': g.eaten,
      'stats.golds': g.golds, 'stats.powers': g.powers, 'stats.timeMs': g.ms, 'stats.missions': out.missions.length,
      'stats.portals': g.portals || 0,
      'stats.scrapsEarned': scraps };
    const set = { ...hatsSet };
    if (!player.stats || !(player.stats.since > 0)) set['stats.since'] = now;
    await jugadores().update({ _id: player._id }, { $inc: inc, ...(Object.keys(set).length ? { $set: set } : {}) });
    if (g.maxCombo > 0 && !(player.stats && player.stats.maxCombo >= g.maxCombo)) {
      await jugadores().update({ _id: player._id, $or: [{ 'stats.maxCombo': { $lt: g.maxCombo } }, { 'stats.maxCombo': { $exists: false } }] },
        { $set: { 'stats.maxCombo': g.maxCombo } });
    }
    if (!(player.stats && player.stats.maxLen >= g.length)) {
      await jugadores().update({ _id: player._id, $or: [{ 'stats.maxLen': { $lt: g.length } }, { 'stats.maxLen': { $exists: false } }] },
        { $set: { 'stats.maxLen': g.length } });
    }
    out.xp = xp; out.scraps = scraps;
    out.level = Meta.levelInfo((player.xp || 0) + xp);
    out.totalScraps = (player.scraps || 0) + scraps;
    out.season = { points: se.points, name: seasonName(key) };
    if (Math.random() < 0.02) prune(now).catch(() => {});
    return out;
  }
  async function prune(now) {
    await misiones().removeMany({ day: { $lt: dayKeyOf(now - 8 * DAY) } });
    await temporadas().removeMany({ season: { $lt: prevSeasons(now, 13)[12] } });
  }
  const dayKeyOf = (t) => new Date(t - OFFSET).toISOString().slice(0, 10);

  // ----- rutas (jugador identificado) -----
  async function handle(url, body, player) {
    const r = url.pathname;
    if (r === '/api/missions') {
      return [200, { ...missionView(await missionsOf(player)), nextInMs: msToNextDay() }];
    }
    if (r === '/api/shop') {
      const li = Meta.levelInfo(player.xp || 0);
      return [200, { scraps: player.scraps || 0, level: li.level, hat: player.hat || null, owned: Object.keys(player.hats || {}),
        hats: Meta.HATS.map((h) => ({ id: h.id, name: h.name, price: h.price || null, level: h.level || 0, season: !!h.season })),
        skin: player.skin || null, ownedSkins: Object.keys(player.skins || {}) }];
    }
    if (r === '/api/shop/buy-skin') {
      const k = SKIN.get(body.id);
      if (!k || !k.unlock.price) return [404, { error: 'Ese color no está a la venta.' }];
      if (player.skins && player.skins[k.id]) return [400, { error: 'Ya tienes ese color.' }];
      if (Meta.levelInfo(player.xp || 0).level < (k.unlock.level || 0)) return [400, { error: `Necesitas nivel ${k.unlock.level} para comprarlo.` }];
      if ((player.scraps || 0) < k.unlock.price) return [400, { error: `Te faltan ${k.unlock.price - (player.scraps || 0)} recortes.` }];
      const ok = await jugadores().update({ _id: player._id, scraps: { $gte: k.unlock.price }, [`skins.${k.id}`]: { $exists: false } },
        { $inc: { scraps: -k.unlock.price, 'stats.skinsBought': 1 }, $set: { [`skins.${k.id}`]: Date.now(), skin: k.id } });
      if (!ok) return [400, { error: 'No se pudo comprar. Revisa tus recortes.' }];
      return [200, { ok: true, scraps: (player.scraps || 0) - k.unlock.price, skin: k.id }];
    }
    if (r === '/api/shop/equip-skin') {
      const k = SKIN.get(body.id);
      if (!k) return [404, { error: 'Ese color no existe.' }];
      if (!Meta.skinUnlocked(k, bestMax(player), player.achievements, player.skins)) return [400, { error: 'Todavía no tienes ese color.' }];
      await jugadores().update({ _id: player._id }, { $set: { skin: k.id } });
      return [200, { ok: true, skin: k.id }];
    }
    if (r === '/api/shop/buy') {
      const h = HAT.get(body.id);
      if (!h) return [404, { error: 'Ese gorro no existe.' }];
      if (h.season) return [400, { error: 'Este gorro solo se gana en la temporada.' }];
      if (player.hats && player.hats[h.id]) return [400, { error: 'Ya tienes ese gorro.' }];
      if (Meta.levelInfo(player.xp || 0).level < (h.level || 0)) return [400, { error: `Necesitas nivel ${h.level} para comprarlo.` }];
      if ((player.scraps || 0) < h.price) return [400, { error: `Te faltan ${h.price - (player.scraps || 0)} recortes.` }];
      // atómico: no deja comprar dos veces ni gastar recortes que no hay
      const ok = await jugadores().update({ _id: player._id, scraps: { $gte: h.price }, [`hats.${h.id}`]: { $exists: false } },
        { $inc: { scraps: -h.price, 'stats.hatsBought': 1 }, $set: { [`hats.${h.id}`]: Date.now(), hat: h.id } });
      if (!ok) return [400, { error: 'No se pudo comprar. Revisa tus recortes.' }];
      return [200, { ok: true, scraps: (player.scraps || 0) - h.price, hat: h.id }];
    }
    if (r === '/api/shop/equip') {
      const id = body.id === null || body.id === '' ? null : String(body.id);
      if (id && !(player.hats && player.hats[id])) return [400, { error: 'Todavía no tienes ese gorro.' }];
      await jugadores().update({ _id: player._id }, { $set: { hat: id } });
      return [200, { ok: true, hat: id }];
    }
    if (r === '/api/stats') {
      const st = player.stats || {};
      return [200, { stats: { games: st.games || 0, byMode: st.byMode || {}, score: st.score || 0, eaten: st.eaten || 0,
        golds: st.golds || 0, powers: st.powers || 0, timeMs: st.timeMs || 0, maxLen: st.maxLen || 0, missions: st.missions || 0,
        maxCombo: st.maxCombo || 0, portals: st.portals || 0, skinsBought: st.skinsBought || 0,
        scrapsEarned: st.scrapsEarned || 0, hatsBought: st.hatsBought || 0, since: st.since || 0 },
        totalGames: player.games || 0, best: { comp: player.best.comp.score, libre: player.best.libre.score,
          tiempo: player.best.tiempo ? player.best.tiempo.score : 0 },
        duels: { wins: player.duelWins || 0, losses: player.duelLosses || 0 },
        achievements: Object.keys(player.achievements || {}).length, achievementsTotal: Meta.ACHIEVEMENTS.length,
        ...Meta.levelInfo(player.xp || 0), xp: player.xp || 0, hats: Object.keys(player.hats || {}).length, hatsTotal: Meta.HATS.length,
        skins: Meta.SKINS.filter((k) => Meta.skinUnlocked(k, bestMax(player), player.achievements, player.skins)).length, skinsTotal: Meta.SKINS.length }];
    }
    if (r === '/api/season') {
      const key = seasonKey();
      const mine = await seasonEntry(player._id, key);
      const base = { season: key, points: { $gt: 0 } };
      const top = (await temporadas().find(base, { sort: { points: -1, at: 1 }, limit: 50 }))
        .map((e) => ({ name: e.name, region: e.region, score: e.points }));
      return [200, { key, name: seasonName(key), endsInMs: seasonEndsInMs(), points: mine ? mine.points : 0,
        rank: await seasonRankOf(mine), total: await temporadas().count(base), top,
        tiers: SEASON_TIERS.map((t, i) => ({ ...t, hatName: t.hat ? HAT.get(t.hat).name : null,
          claimed: !!(mine && mine.claimed && mine.claimed[i]) })),
        history: await seasonHistory(player._id) }];
    }
    return null;
  }

  // Para el perfil público
  async function publicInfo(p) {
    const se = await seasonEntry(p._id);
    return { level: Meta.levelInfo(p.xp || 0).level, hat: p.hat || null, skin: p.skin || null, seasonPoints: se ? se.points : 0,
      medals: (await seasonHistory(p._id)).filter((h) => h.medal).map((h) => ({ medal: h.medal, name: h.name, rank: h.rank })) };
  }

  return { onFinish, summary, handle, publicInfo, seasonKey, seasonName };
}

module.exports = { createProgress, xpForGame, scrapsForGame, seasonKey, seasonEndsInMs, SEASON_TIERS };
