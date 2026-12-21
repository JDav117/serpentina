/*
 * clanes.js — Clanes (inspirados en los juegos de móvil, sin chat).
 *
 *  clanes      → { _id, name, nameLower (único), emblem:{shape,color,icon}, desc, type, minScore,
 *                  region, members, createdAt }
 *                type: 'open' (entra quien cumpla el récord mínimo) | 'request' (piden entrar) | 'closed'
 *  solicitudes → { _id:'clanId:pid', clanId, pid, name, region, best, at }
 *  jugadores.clan → { id, role: 'leader' | 'coleader' | 'member', joinedAt }
 *
 *  Hasta 50 miembros. Puntos de la semana = suma del mejor puntaje competitivo semanal de cada miembro.
 *  Líder: todo. Colíder: aceptar/rechazar y expulsar miembros. Miembro: jugar y salir.
 */
'use strict';
const crypto = require('crypto');
const { revisarNombre, revisarTexto } = require('./nombres.js');

const MAX_MEMBERS = 50;
const MAX_REQUESTS = 3;            // solicitudes pendientes por jugador
const SHAPES = 4, COLORS = 8, ICONS = 12;
const ROLE_ORDER = { leader: 0, coleader: 1, member: 2 };

function cleanClanName(n) {
  if (typeof n !== 'string') return null;
  const s = n.normalize('NFC').trim().replace(/\s+/g, ' ');
  return /^[A-Za-z0-9ÁÉÍÓÚáéíóúÑñÜü _-]{3,20}$/.test(s) ? s : null;
}
function cleanEmblem(e) {
  const int = (v, max) => (Number.isInteger(v) && v >= 0 && v < max ? v : 0);
  return { shape: int(e && e.shape, SHAPES), color: int(e && e.color, COLORS), icon: int(e && e.icon, ICONS) };
}
const cleanType = (t) => (t === 'request' || t === 'closed' ? t : 'open');
const cleanMin = (m) => (Number.isInteger(m) && m >= 0 ? Math.min(m, 100000) : 0);

function createClans({ store, social }) {
  const clanes = () => store.col('clanes');
  const solicitudes = () => store.col('solicitudes');
  const jugadores = () => store.col('jugadores');
  const semanas = () => store.col('semanas');

  const brief = (c) => ({ id: c._id, name: c.name, emblem: c.emblem, region: c.region, members: c.members,
    type: c.type, minScore: c.minScore, desc: c.desc });

  // Puntos y puesto de la semana para uno o varios clanes
  async function weekTable() { return store.clanRanking(social.weekKey()); }
  async function pointsOf(clanId, table) {
    const t = table || await weekTable();
    const i = t.findIndex((x) => x.id === clanId);
    return i < 0 ? { points: 0, rank: null, ranked: t.length } : { points: t[i].points, rank: i + 1, ranked: t.length };
  }

  // Miembros de verdad (y corrige el contador si se desordenó)
  async function membersOf(c) {
    const ps = await jugadores().find({ 'clan.id': c._id });
    if (ps.length !== c.members) await clanes().update({ _id: c._id }, { $set: { members: ps.length } });
    const week = social.weekKey();
    const wk = ps.length ? await semanas().find({ week, pid: { $in: ps.map((p) => p._id) } }) : [];
    const wmap = new Map(wk.map((e) => [e.pid, e.best]));
    return ps.map((p) => ({ name: p.name, region: p.region, role: p.clan.role, joinedAt: p.clan.joinedAt,
      best: p.best ? p.best.comp.score : 0, week: wmap.get(p._id) || 0, _id: p._id }))
      .sort((a, b) => b.week - a.week || ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || b.best - a.best);
  }

  // Cambia el clan del jugador y mueve sus puntos de la semana con él
  async function setClan(pid, clan) {
    await store.updatePlayer(pid, { clan });
    await semanas().updateMany({ week: social.weekKey(), pid }, { $set: { clan: clan ? clan.id : null } });
  }

  // Entrar al clan (atómico: no pasa de 50 ni entra a dos clanes)
  async function addMember(c, p) {
    if (!(await clanes().update({ _id: c._id, members: { $lt: MAX_MEMBERS } }, { $inc: { members: 1 } }))) {
      return 'El clan está lleno (50 miembros).';
    }
    const clan = { id: c._id, role: 'member', joinedAt: Date.now() };
    if (!(await jugadores().update({ _id: p._id, clan: null }, { $set: { clan } }))) {
      await clanes().update({ _id: c._id }, { $inc: { members: -1 } });
      return 'Ese jugador ya está en otro clan.';
    }
    await semanas().updateMany({ week: social.weekKey(), pid: p._id }, { $set: { clan: c._id } });
    await solicitudes().removeMany({ pid: p._id });
    return null;
  }

  // Salir (o ser expulsado). Si sale el líder, sube el colíder más antiguo (o el miembro más antiguo).
  async function removeMember(c, pid) {
    await setClan(pid, null);
    await clanes().update({ _id: c._id }, { $inc: { members: -1 } });
    const rest = await jugadores().find({ 'clan.id': c._id }, { sort: { 'clan.joinedAt': 1 } });
    if (!rest.length) { await dissolve(c); return { dissolved: true }; }
    if (!rest.some((p) => p.clan.role === 'leader')) {
      const heir = rest.find((p) => p.clan.role === 'coleader') || rest[0];
      await store.updatePlayer(heir._id, { clan: { ...heir.clan, role: 'leader' } });
      return { newLeader: heir.name };
    }
    return {};
  }
  async function dissolve(c) {
    for (const p of await jugadores().find({ 'clan.id': c._id })) await setClan(p._id, null);
    await solicitudes().removeMany({ clanId: c._id });
    await semanas().updateMany({ clan: c._id }, { $set: { clan: null } });
    await clanes().remove({ _id: c._id });
  }

  // Resumen para el perfil de un jugador
  async function clanBrief(p) {
    if (!p.clan) return null;
    const c = await clanes().get(p.clan.id);
    return c ? { id: c._id, name: c.name, emblem: c.emblem, role: p.clan.role } : null;
  }

  async function clanView(c, viewer) {
    const table = await weekTable();
    const members = await membersOf(c);
    const view = { ...brief(c), members: members.length, createdAt: c.createdAt, ...(await pointsOf(c._id, table)),
      list: members.map(({ _id, ...m }) => m) };
    if (viewer) {
      const mine = viewer.clan && viewer.clan.id === c._id;
      view.myRole = mine ? viewer.clan.role : null;
      if (!mine) {
        view.requested = !!(await solicitudes().get(`${c._id}:${viewer._id}`));
        view.canJoin = !viewer.clan && c.type !== 'closed' && members.length < MAX_MEMBERS &&
          (viewer.best ? viewer.best.comp.score : 0) >= (c.minScore || 0);
      }
      if (mine && view.myRole !== 'member') {
        view.requests = (await solicitudes().find({ clanId: c._id }, { sort: { at: 1 } }))
          .map((r) => ({ name: r.name, region: r.region, best: r.best, at: r.at }));
      }
    }
    return view;
  }

  // ---------- Rutas (jugador identificado) ----------
  async function handle(url, body, player) {
    const r = url.pathname;
    if (!r.startsWith('/api/clan')) return null;
    const me = player._id;
    const myClan = player.clan ? await clanes().get(player.clan.id) : null;
    if (player.clan && !myClan) { await setClan(me, null); player.clan = null; }   // clan borrado
    const role = myClan ? player.clan.role : null;
    const findMember = async (name) => {
      const p = typeof name === 'string' ? await store.getPlayerByName(name) : null;
      return p && p.clan && myClan && p.clan.id === myClan._id ? p : null;
    };

    if (r === '/api/clan/mine') {
      if (myClan) return [200, { clan: await clanView(myClan, player) }];
      const table = await weekTable();
      const pts = new Map(table.map((t, i) => [t.id, { points: t.points, rank: i + 1 }]));
      const near = await clanes().find({ region: player.region, type: { $ne: 'closed' }, members: { $lt: MAX_MEMBERS } },
        { sort: { members: -1 }, limit: 10 });
      const top = table.slice(0, 10).map((t) => t.id);
      const topDocs = top.length ? await clanes().find({ _id: { $in: top } }) : [];
      const seen = new Set();
      const suggestions = [...near, ...topDocs].filter((c) => !seen.has(c._id) && seen.add(c._id))
        .map((c) => ({ ...brief(c), ...(pts.get(c._id) || { points: 0, rank: null }) }));
      const requests = (await solicitudes().find({ pid: me })).map((s) => s.clanId);
      return [200, { clan: null, suggestions, requestedIds: requests, myBest: player.best.comp.score }];
    }

    if (r === '/api/clan/ranking') {
      const table = await weekTable();
      return [200, { week: social.weekKey(), nextInMs: social.msToNextWeek(), top: table.slice(0, 50),
        mine: myClan ? await pointsOf(myClan._id, table) : null, myId: myClan ? myClan._id : null }];
    }

    if (r === '/api/clan/search') {
      const q = String(body.q || '').toLowerCase().trim().slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (q.length < 2) return [400, { error: 'Escribe al menos 2 letras.' }];
      const list = await clanes().find({ nameLower: { $regex: q } }, { sort: { members: -1 }, limit: 20 });
      const table = await weekTable();
      const pts = new Map(table.map((t, i) => [t.id, { points: t.points, rank: i + 1 }]));
      return [200, { clans: list.map((c) => ({ ...brief(c), ...(pts.get(c._id) || { points: 0, rank: null }) })) }];
    }

    if (r === '/api/clan/view') {
      const c = typeof body.id === 'string' ? await clanes().get(body.id) : null;
      if (!c) return [404, { error: 'Ese clan ya no existe.' }];
      return [200, { clan: await clanView(c, player) }];
    }

    if (r === '/api/clan/create') {
      if (myClan) return [400, { error: 'Ya estás en un clan. Sal primero para crear otro.' }];
      const name = cleanClanName(body.name);
      if (!name) return [400, { error: 'Nombre del clan: 3 a 20 letras, números, espacio, _ o -' }];
      const bad = revisarNombre(name);
      if (bad) return [400, { error: bad }];
      const desc = String(body.desc || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (desc && revisarTexto(desc)) return [400, { error: 'La descripción tiene palabras no permitidas.' }];
      const id = crypto.randomBytes(12).toString('hex');
      const doc = { _id: id, name, nameLower: name.toLowerCase(), emblem: cleanEmblem(body.emblem), desc,
        type: cleanType(body.type), minScore: cleanMin(body.minScore), region: player.region, members: 1, createdAt: Date.now() };
      if (!(await clanes().insert(doc))) return [409, { error: 'Ya existe un clan con ese nombre.' }];
      const clan = { id, role: 'leader', joinedAt: Date.now() };
      if (!(await jugadores().update({ _id: me, clan: null }, { $set: { clan } }))) {
        await clanes().remove({ _id: id });
        return [400, { error: 'Ya estás en un clan.' }];
      }
      await semanas().updateMany({ week: social.weekKey(), pid: me }, { $set: { clan: id } });
      await solicitudes().removeMany({ pid: me });
      return [200, { clan: await clanView(await clanes().get(id), { ...player, clan }) }];
    }

    if (r === '/api/clan/join') {
      if (myClan) return [400, { error: 'Ya estás en un clan.' }];
      const c = typeof body.id === 'string' ? await clanes().get(body.id) : null;
      if (!c) return [404, { error: 'Ese clan ya no existe.' }];
      if (c.type === 'closed') return [403, { error: 'Este clan está cerrado.' }];
      const best = player.best ? player.best.comp.score : 0;
      if (best < (c.minScore || 0)) return [403, { error: `Necesitas un récord competitivo de ${c.minScore} para entrar.` }];
      if (c.type === 'request') {
        if (await solicitudes().count({ pid: me }) >= MAX_REQUESTS && !(await solicitudes().get(`${c._id}:${me}`))) {
          return [400, { error: `Puedes tener máximo ${MAX_REQUESTS} solicitudes esperando. Cancela alguna.` }];
        }
        await solicitudes().update({ _id: `${c._id}:${me}` },
          { $set: { clanId: c._id, pid: me, name: player.name, region: player.region, best, at: Date.now() } }, { upsert: true });
        return [200, { requested: true }];
      }
      const err = await addMember(c, player);
      if (err) return [400, { error: err }];
      return [200, { joined: true }];
    }

    if (r === '/api/clan/cancel-request') {
      await solicitudes().remove({ _id: `${String(body.id)}:${me}` });
      return [200, { ok: true }];
    }

    // --- Desde aquí hay que estar en un clan ---
    if (!myClan) return [400, { error: 'No estás en ningún clan.' }];

    if (r === '/api/clan/leave') {
      const res = await removeMember(myClan, me);
      return [200, { ok: true, ...res }];
    }

    if (r === '/api/clan/answer') {
      if (role === 'member') return [403, { error: 'Solo el líder y los colíderes aceptan solicitudes.' }];
      const p = typeof body.name === 'string' ? await store.getPlayerByName(body.name) : null;
      const req = p ? await solicitudes().get(`${myClan._id}:${p._id}`) : null;
      if (!req) return [404, { error: 'Esa solicitud ya no existe.' }];
      await solicitudes().remove({ _id: req._id });
      if (!body.accept) return [200, { ok: true }];
      const err = await addMember(myClan, p);
      return err ? [400, { error: err }] : [200, { ok: true }];
    }

    if (r === '/api/clan/kick') {
      const p = await findMember(body.name);
      if (!p || p._id === me) return [404, { error: 'Ese jugador no está en tu clan.' }];
      const canKick = role === 'leader' || (role === 'coleader' && p.clan.role === 'member');
      if (!canKick) return [403, { error: 'No puedes expulsar a ese jugador.' }];
      await removeMember(myClan, p._id);
      return [200, { ok: true }];
    }

    if (r === '/api/clan/role') {
      if (role !== 'leader') return [403, { error: 'Solo el líder cambia los cargos.' }];
      const p = await findMember(body.name);
      if (!p || p._id === me) return [404, { error: 'Ese jugador no está en tu clan.' }];
      if (body.role === 'leader') {                       // pasar el liderazgo
        await store.updatePlayer(p._id, { clan: { ...p.clan, role: 'leader' } });
        await store.updatePlayer(me, { clan: { ...player.clan, role: 'coleader' } });
        return [200, { ok: true }];
      }
      const newRole = body.role === 'coleader' ? 'coleader' : 'member';
      await store.updatePlayer(p._id, { clan: { ...p.clan, role: newRole } });
      return [200, { ok: true }];
    }

    if (r === '/api/clan/edit') {
      if (role !== 'leader') return [403, { error: 'Solo el líder edita el clan.' }];
      const desc = String(body.desc || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (desc && revisarTexto(desc)) return [400, { error: 'La descripción tiene palabras no permitidas.' }];
      await clanes().update({ _id: myClan._id }, { $set: { emblem: cleanEmblem(body.emblem), desc,
        type: cleanType(body.type), minScore: cleanMin(body.minScore) } });
      return [200, { clan: await clanView(await clanes().get(myClan._id), player) }];
    }

    return [404, { error: 'No encontrado' }];
  }

  // ---------- Para el panel de administración ----------
  async function adminAction(action, c, body) {
    if (action === 'delete') { await dissolve(c); return { detail: 'clan disuelto' }; }
    if (action === 'rename') {
      const name = cleanClanName(body.name);
      if (!name) return { error: 'Nombre inválido' };
      if (!(await clanes().update({ _id: c._id }, { $set: { name, nameLower: name.toLowerCase() } }))) return { error: 'Ese nombre ya existe' };
      return { detail: name };
    }
    if (action === 'clear-desc') { await clanes().update({ _id: c._id }, { $set: { desc: '' } }); return { detail: 'descripción borrada' }; }
    return { error: 'Acción desconocida' };
  }

  return { handle, clanBrief, removeMember, adminAction, cleanClanName };
}

module.exports = { createClans, MAX_MEMBERS };
