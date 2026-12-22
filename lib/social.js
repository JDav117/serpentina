/*
 * social.js — Ranking semanal, perfil de jugador, amigos y retos entre amigos.
 *
 *  semanas  → { _id:'2026-12-21:pid', week, pid, name, region, clan, best, len, at }
 *             mejor puntaje COMPETITIVO de cada jugador en la semana (lunes a domingo, hora Colombia)
 *  amigos   → { _id:'pidA|pidB', a, b, from, status:'pending'|'ok', at }   (a < b)
 *  desafios → { _id, from, to, seed, createdAt, expiresAt, fromStarted, toStarted, fromScore, toScore, done }
 *             cada uno juega UNA vez el mismo mapa; gana el que haga más puntos.
 */
'use strict';
const crypto = require('crypto');

const OFFSET = 5 * 3600000;                  // Colombia UTC-5
const DAY = 86400000;
const MAX_FRIENDS = 100;
const DUEL_TTL = 48 * 3600000;
const MAX_OPEN_DUELS = 5;

// Semana = fecha del lunes (hora Colombia)
function weekKey(t = Date.now()) {
  const local = t - OFFSET;
  const dow = new Date(local).getUTCDay();             // 0 = domingo
  const monday = local - ((dow + 6) % 7) * DAY;
  return new Date(monday).toISOString().slice(0, 10);
}
function msToNextWeek(t = Date.now()) {
  const local = t - OFFSET;
  const dow = new Date(local).getUTCDay();
  const startOfDay = local - (local % DAY);
  return startOfDay + (((8 - dow) % 7) || 7) * DAY - local;
}
const pairId = (x, y) => (x < y ? `${x}|${y}` : `${y}|${x}`);

function createSocial({ store, send, cleanName }) {
  const semanas = () => store.col('semanas');
  const amigos = () => store.col('amigos');
  const desafios = () => store.col('desafios');
  const jugadores = () => store.col('jugadores');

  // ---------- Semana ----------
  async function recordWeek(player, score, len, at) {
    if (!(score > 0)) return false;
    const week = weekKey(at);
    const id = `${week}:${player._id}`;
    const fields = { name: player.name, region: player.region, clan: player.clan ? player.clan.id : null };
    if (await semanas().update({ _id: id, best: { $lt: score } }, { $set: { ...fields, best: score, len, at } })) return true;
    return semanas().insert({ _id: id, week, pid: player._id, ...fields, best: score, len, at });
  }
  async function weekEntry(pid, week = weekKey()) { return semanas().get(`${week}:${pid}`); }
  async function weekRanking(region, limit, meEntry) {
    const week = weekKey();
    const base = { week, best: { $gt: 0 }, ...(region ? { region } : {}) };
    const top = (await semanas().find(base, { sort: { best: -1, at: 1 }, limit }))
      .map((e) => ({ name: e.name, score: e.best, length: e.len, region: e.region }));
    const total = await semanas().count(base);
    let rank = null;
    if (meEntry && meEntry.best > 0 && (!region || meEntry.region === region)) {
      rank = 1 + await semanas().count({ ...base, $or: [{ best: { $gt: meEntry.best } }, { best: meEntry.best, at: { $lt: meEntry.at } }] });
    }
    return { top, total, rank, myScore: meEntry ? meEntry.best : 0 };
  }
  async function pruneWeeks() {
    await semanas().removeMany({ week: { $lt: weekKey(Date.now() - 35 * DAY) } });
  }

  // ---------- Amigos ----------
  async function friendship(a, b) { return amigos().get(pairId(a, b)); }
  async function friendsOf(pid) {
    const rows = await amigos().find({ $or: [{ a: pid }, { b: pid }] }, { sort: { at: -1 } });
    const ids = rows.map((r) => (r.a === pid ? r.b : r.a));
    const ps = ids.length ? await jugadores().find({ _id: { $in: ids } }) : [];
    const byId = new Map(ps.map((p) => [p._id, p]));
    return rows.map((r) => ({ row: r, other: byId.get(r.a === pid ? r.b : r.a) })).filter((x) => x.other);
  }
  const friendStatus = (row, me) => (!row ? 'none' : row.status === 'ok' ? 'friends' : row.from === me ? 'sent' : 'received');

  // ---------- Retos entre amigos ----------
  function duelView(d, me, names) {
    const mine = d.from === me ? 'from' : 'to', theirs = mine === 'from' ? 'to' : 'from';
    const now = Date.now();
    const expired = now > d.expiresAt;
    const myScore = d[mine + 'Score'], theirScore = d[theirs + 'Score'];
    const myStarted = !!d[mine + 'Started'];
    const myDone = myScore != null || (expired && myStarted);
    const theirDone = theirScore != null || (expired && d[theirs + 'Started']);
    let state;
    if (myDone && theirDone) {
      const a = myScore || 0, b = theirScore || 0;
      state = a > b ? 'win' : a < b ? 'lose' : 'tie';
    } else if (expired) state = myDone ? 'win' : theirDone ? 'lose' : 'expired';   // el que no jugó, pierde
    else if (!myStarted) state = 'play';
    else if (myScore == null) state = 'playing';
    else state = 'waiting';
    return { id: d._id, opponent: names.get(d[theirs]) || '(jugador borrado)', sentByMe: mine === 'from',
      myScore: myScore == null ? null : myScore, theirScore: myDone ? theirScore : null,
      theirPlayed: theirScore != null, state, createdAt: d.createdAt, expiresInMs: Math.max(0, d.expiresAt - now) };
  }
  async function duelsOf(pid, limit = 20) {
    const list = await desafios().find({ $or: [{ from: pid }, { to: pid }] }, { sort: { createdAt: -1 }, limit });
    const ids = [...new Set(list.flatMap((d) => [d.from, d.to]))];
    const ps = ids.length ? await jugadores().find({ _id: { $in: ids } }) : [];
    const names = new Map(ps.map((p) => [p._id, p.name]));
    return list.map((d) => duelView(d, pid, names));
  }
  // Al empezar una partida de reto: marca el intento (uno solo por jugador)
  async function duelStart(player, duelId) {
    const d = typeof duelId === 'string' ? await desafios().get(duelId) : null;
    if (!d || (d.from !== player._id && d.to !== player._id)) return { error: 'Ese reto no existe.' };
    if (Date.now() > d.expiresAt) return { error: 'Ese reto ya venció.' };
    const side = d.from === player._id ? 'from' : 'to';
    const ok = await desafios().update({ _id: d._id, [side + 'Started']: { $ne: true } }, { $set: { [side + 'Started']: true } });
    if (!ok) return { error: 'Ya jugaste este reto. Solo hay un intento.' };
    return { seed: d.seed, side };
  }
  async function duelFinish(duelId, side, player, score) {
    await desafios().update({ _id: duelId, [side + 'Score']: null }, { $set: { [side + 'Score']: score, [side + 'At']: Date.now() } });
    const d = await desafios().get(duelId);
    if (!d) return null;
    const other = side === 'from' ? d.to : d.from;
    // Si los dos ya jugaron, se cuenta una sola vez quién ganó
    if (d.fromScore != null && d.toScore != null &&
        await desafios().update({ _id: d._id, done: { $ne: true } }, { $set: { done: true } })) {
      if (d.fromScore !== d.toScore) {
        const [w, l] = d.fromScore > d.toScore ? [d.from, d.to] : [d.to, d.from];
        await store.updatePlayer(w, {}, { duelWins: 1 });
        await store.updatePlayer(l, {}, { duelLosses: 1 });
      }
    }
    const op = await store.getPlayer(other);
    return duelView(d, player._id, new Map([[other, op ? op.name : '(jugador borrado)']]));
  }

  // Avisos para los botones del inicio
  async function badges(pid) {
    const friends = await amigos().count({ $or: [{ a: pid }, { b: pid }], status: 'pending', from: { $ne: pid } });
    const now = Date.now();
    const duels = await desafios().count({ $or: [
      { to: pid, toStarted: { $ne: true }, expiresAt: { $gt: now } },
      { from: pid, fromStarted: { $ne: true }, expiresAt: { $gt: now } }] });
    return { friends, duels };
  }

  // ---------- Perfil público ----------
  async function profileView(p, viewer, extra) {
    const week = await weekEntry(p._id);
    const view = {
      name: p.name, region: p.region || 'XX', createdAt: p.createdAt || 0, games: p.games || 0,
      best: { comp: p.best ? p.best.comp.score : 0, libre: p.best ? p.best.libre.score : 0 },
      week: week ? week.best : 0,
      achievements: Object.keys(p.achievements || {}),
      duels: { wins: p.duelWins || 0, losses: p.duelLosses || 0 },
      clan: await extra.clanBrief(p),
      rank: await extra.compRank(p),
      me: !!viewer && viewer._id === p._id,
      ...(extra.publicProgress ? await extra.publicProgress(p) : {}),
    };
    if (viewer && viewer._id !== p._id) view.friend = friendStatus(await friendship(viewer._id, p._id), viewer._id);
    return view;
  }

  // ---------- Rutas (jugador ya identificado) ----------
  async function handle(url, body, player, extra) {
    const me = player._id;
    const r = url.pathname;

    if (r === '/api/player') {
      const name = cleanName(body.name);
      const p = name ? await store.getPlayerByName(name) : null;
      if (!p) return [404, { error: 'Ese jugador no existe.' }];
      return [200, await profileView(p, player, extra)];
    }

    if (r === '/api/friends') {
      const list = await friendsOf(me);
      const week = weekKey();
      const ids = list.filter((x) => x.row.status === 'ok').map((x) => x.other._id);
      const wk = ids.length ? await semanas().find({ week, pid: { $in: ids } }) : [];
      const wmap = new Map(wk.map((e) => [e.pid, e.best]));
      const friends = list.filter((x) => x.row.status === 'ok').map(({ other: o }) => ({
        name: o.name, region: o.region, best: o.best ? o.best.comp.score : 0, libre: o.best ? o.best.libre.score : 0,
        week: wmap.get(o._id) || 0 }))
        .sort((a, b) => b.best - a.best || a.name.localeCompare(b.name));
      const incoming = list.filter((x) => x.row.status === 'pending' && x.row.from !== me)
        .map(({ other: o, row }) => ({ name: o.name, region: o.region, best: o.best ? o.best.comp.score : 0, at: row.at }));
      const outgoing = list.filter((x) => x.row.status === 'pending' && x.row.from === me)
        .map(({ other: o, row }) => ({ name: o.name, region: o.region, at: row.at }));
      return [200, { friends, incoming, outgoing, duels: await duelsOf(me),
        me: { name: player.name, region: player.region, best: player.best.comp.score } }];
    }

    if (r === '/api/friends/add') {
      const name = cleanName(body.name);
      const o = name ? await store.getPlayerByName(name) : null;
      if (!o) return [404, { error: 'No hay ningún jugador con ese nombre.' }];
      if (o._id === me) return [400, { error: 'No puedes agregarte a ti mismo.' }];
      const row = await friendship(me, o._id);
      if (row && row.status === 'ok') return [200, { status: 'friends', name: o.name }];
      if (row && row.from === me) return [200, { status: 'sent', name: o.name }];
      if (row) {                                         // él ya me había enviado solicitud → se aceptan
        await amigos().update({ _id: row._id }, { $set: { status: 'ok', at: Date.now() } });
        return [200, { status: 'friends', name: o.name }];
      }
      if (await amigos().count({ $or: [{ a: me }, { b: me }] }) >= MAX_FRIENDS) {
        return [400, { error: `Llegaste al máximo de ${MAX_FRIENDS} amigos y solicitudes.` }];
      }
      const [a, b] = me < o._id ? [me, o._id] : [o._id, me];
      await amigos().insert({ _id: pairId(me, o._id), a, b, from: me, status: 'pending', at: Date.now() });
      return [200, { status: 'sent', name: o.name }];
    }

    if (r === '/api/friends/answer') {
      const o = cleanName(body.name) ? await store.getPlayerByName(cleanName(body.name)) : null;
      const row = o ? await friendship(me, o._id) : null;
      if (!row || row.status !== 'pending' || row.from === me) return [404, { error: 'Esa solicitud ya no existe.' }];
      if (body.accept) await amigos().update({ _id: row._id }, { $set: { status: 'ok', at: Date.now() } });
      else await amigos().remove({ _id: row._id });
      return [200, { status: body.accept ? 'friends' : 'none' }];
    }

    if (r === '/api/friends/remove') {
      const o = cleanName(body.name) ? await store.getPlayerByName(cleanName(body.name)) : null;
      if (o) await amigos().remove({ _id: pairId(me, o._id) });
      return [200, { status: 'none' }];
    }

    if (r === '/api/duel/create') {
      const o = cleanName(body.name) ? await store.getPlayerByName(cleanName(body.name)) : null;
      const row = o ? await friendship(me, o._id) : null;
      if (!row || row.status !== 'ok') return [400, { error: 'Solo puedes retar a tus amigos.' }];
      const now = Date.now();
      const open = await desafios().count({ from: me, expiresAt: { $gt: now }, done: { $ne: true } });
      if (open >= MAX_OPEN_DUELS) return [400, { error: `Ya tienes ${MAX_OPEN_DUELS} retos abiertos. Espera a que terminen.` }];
      const pending = await desafios().findOne({ expiresAt: { $gt: now }, done: { $ne: true },
        $or: [{ from: me, to: o._id }, { from: o._id, to: me }] });
      if (pending) return [400, { error: `Ya tienes un reto abierto con ${o.name}. Termínalo primero.` }];
      const id = crypto.randomBytes(12).toString('hex');
      await desafios().insert({ _id: id, from: me, to: o._id, seed: crypto.randomBytes(4).readUInt32BE(0),
        createdAt: now, expiresAt: now + DUEL_TTL, fromStarted: false, toStarted: false, fromScore: null, toScore: null, done: false });
      return [200, { id, opponent: o.name }];
    }

    return null;
  }

  // Cuando el admin cambia un nombre o borra un jugador
  async function renameSnapshots(pid, name) {
    await semanas().updateMany({ pid }, { $set: { name } });
  }

  return { weekKey, msToNextWeek, recordWeek, weekEntry, weekRanking, pruneWeeks, handle, duelStart, duelFinish,
    badges, profileView, renameSnapshots };
}

module.exports = { createSocial, weekKey, msToNextWeek };
