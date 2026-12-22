/*
 * Pruebas: inicia el servidor y verifica que
 *  - una partida legítima se acepta con el puntaje correcto
 *  - las trampas se rechazan
 * Ejecutar:  npm test   (tarda ~15 s porque juega en tiempo real)
 */
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const Core = require('../shared/snake-core.js');

const PORT = 3999;
const BASE = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (ok, msg) => { console.log((ok ? '  ✔ ' : '  ✘ ') + msg); ok ? pass++ : fail++; };

async function post(p, body) {
  const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, data: await r.json() };
}

// Bot: busca la comida más cercana (radio) y evita chocar. Devuelve inputs y ticks.
function playBot(seed, maxTicks, crash) {
  const g = Core.createGame(seed);
  const inputs = [];
  const { W, H } = Core.CONFIG;
  const wrap = (a, n) => ((a % n) + n) % n;
  function nearestFoodDir(hx, hy) {
    const R = 24;
    let bestD = -1, bestDist = 1e9;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const v = g.grid[wrap(hy + dy, H) * W + wrap(hx + dx, W)];
      if (v !== Core.FOOD && v !== Core.GOLD) continue;
      const dist = Math.abs(dx) + Math.abs(dy);
      if (dist < bestDist) { bestDist = dist; bestD = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3); }
    }
    return bestD;
  }
  while (g.alive && g.tick < maxTicks) {
    const [hx, hy] = Core.headXY(g);
    const want = nearestFoodDir(hx, hy);
    let best = null;
    for (let d = 0; d < 4; d++) {
      if ((d + 2) % 4 === g.dir) continue;
      const nx = (hx + Core.DX[d] + W) % W, ny = (hy + Core.DY[d] + H) % H;
      const v = g.grid[ny * W + nx];
      let s = (v === Core.FOOD || v === Core.GOLD || Core.isPower(v)) ? 100 : (v === Core.EMPTY ? 1 : -100);
      if (d === want) s += 20;
      if (d === g.dir) s += 0.5;
      if (!best || s > best.score) best = { d, score: s };
    }
    if (best.d !== g.dir && Core.setDir(g, best.d)) inputs.push([g.tick, best.d]);
    Core.step(g);
  }
  // crash: termina chocando con su propio cuello (3 giros seguidos en el mismo sentido)
  for (let k = 0; crash && g.alive && k < 3; k++) {
    const d = (g.dir + 1) % 4;
    if (Core.setDir(g, d)) inputs.push([g.tick, d]);
    Core.step(g);
  }
  return { inputs, ticks: g.tick, score: g.score, ms: g.elapsedMs, alive: g.alive, powers: g.powers };
}

// Juega una partida corta de verdad (esperando el tiempo real) y la termina
async function playAndFinish(pl, start, ticks = 50, crash = false) {
  const s = await post('/api/start', { playerId: pl.playerId, key: pl.key, ...start });
  if (s.status !== 200) return s;
  const run = playBot(s.data.seed, ticks, crash);
  await sleep(run.ms + 200);
  const r = await post('/api/finish', { playerId: pl.playerId, key: pl.key, sessionId: s.data.sessionId, inputs: run.inputs, ticks: run.ticks });
  return { ...r, seed: s.data.seed, run };
}

async function fase2(me, rival, ADMIN) {
  const auth = (p) => ({ playerId: p.playerId, key: p.key });

  console.log('Nombres:');
  check((await post('/api/register', { name: 'Hijueputa', region: 'CO' })).status === 400, 'nombre grosero rechazado al registrarse');
  const cn = (await post('/api/check-name', { name: 'P3nd3j0' })).data;
  check(cn.ok === false && cn.reason === 'filtro', 'check-name avisa groserías escritas con números');
  check((await post('/api/register', { name: 'Admin', region: 'CO' })).status === 400, 'nombres reservados (Admin) rechazados');
  check((await post('/api/check-name', { name: 'Calculo' })).data.ok === true, 'no bloquea nombres sanos que contienen letras parecidas');

  console.log('Semana:');
  const wk = await (await fetch(BASE + '/api/ranking?mode=week&region=CO&me=Tester')).json();
  const myBest = (await post('/api/profile', auth(me))).data.week.best;
  check(wk.mode === 'week' && /^\d{4}-\d{2}-\d{2}$/.test(wk.week) && wk.nextInMs > 0, 'ranking semanal con fecha del lunes');
  check(myBest === 0 || (wk.world.rank === 1 && wk.world.top[0].score === myBest), `tu mejor puntaje de la semana cuenta (${myBest})`);

  console.log('Amigos:');
  const amiga = (await post('/api/register', { name: 'Amiga', region: 'CO' })).data;
  let r = await post('/api/friends/add', { ...auth(me), name: 'amiga' });
  check(r.data.status === 'sent', 'enviar solicitud de amistad');
  check((await post('/api/profile', auth(amiga))).data.badges.friends === 1, 'el otro ve el aviso de solicitud');
  r = await post('/api/friends', auth(amiga));
  check(r.data.incoming.length === 1 && r.data.incoming[0].name === 'Tester', 'la solicitud aparece en su lista');
  r = await post('/api/friends/answer', { ...auth(amiga), name: 'Tester', accept: true });
  r = await post('/api/friends', auth(me));
  check(r.data.friends.some((f) => f.name === 'Amiga'), 'aceptada: ya son amigos');
  r = await post('/api/player', { ...auth(me), name: 'Amiga' });
  check(r.status === 200 && r.data.friend === 'friends' && r.data.name === 'Amiga', 'perfil de jugador con estado de amistad');
  check((await post('/api/duel/create', { ...auth(me), name: 'Rival' })).status === 400, 'no puedes retar a quien no es tu amigo');

  console.log('Reto entre amigos:');
  r = await post('/api/duel/create', { ...auth(me), name: 'Amiga' });
  check(r.status === 200 && r.data.id, 'crear reto a un amigo');
  const duelId = r.data.id;
  const g1 = await playAndFinish(me, { mode: 'duel', duelId });
  check(g1.status === 200 && g1.data.duel && g1.data.duel.state === 'waiting', 'el retador juega y espera al amigo');
  check((await post('/api/start', { ...auth(me), mode: 'duel', duelId })).status === 403, 'solo hay un intento por reto');
  check((await post('/api/profile', auth(amiga))).data.badges.duels === 1, 'el amigo ve el aviso del reto');
  const g2 = await playAndFinish(amiga, { mode: 'duel', duelId });
  check(g2.seed === g1.seed, 'los dos juegan el mismo mapa');
  const expect = g2.run.score > g1.run.score ? 'win' : g2.run.score < g1.run.score ? 'lose' : 'tie';
  check(g2.status === 200 && g2.data.duel.state === expect, `resultado del reto (${g1.run.score} vs ${g2.run.score}: ${expect})`);
  r = await post('/api/friends', auth(me));
  check(r.data.duels[0].theirScore === g2.run.score, 'el retador ve el puntaje del amigo');

  console.log('Clanes:');
  r = await post('/api/clan/create', { ...auth(me), name: 'Los Cuyes', emblem: { shape: 1, color: 3, icon: 2 }, type: 'open', desc: 'Desde Mocoa' });
  check(r.status === 200 && r.data.clan.myRole === 'leader' && r.data.clan.members === 1, 'crear clan (quedas de líder)');
  const clanId = r.data.clan.id;
  check((await post('/api/clan/create', { ...auth(amiga), name: 'los cuyes' })).status === 409, 'nombre de clan repetido rechazado');
  check((await post('/api/clan/create', { ...auth(amiga), name: 'Clan Mierda' })).status === 400, 'nombre de clan grosero rechazado');
  r = await post('/api/clan/join', { ...auth(amiga), id: clanId });
  check(r.data.joined === true, 'clan abierto: se entra directo');
  await post('/api/clan/edit', { ...auth(me), type: 'request', desc: 'Pidan entrada', emblem: { shape: 2 } });
  r = await post('/api/clan/join', { ...auth(rival), id: clanId });
  check(r.data.requested === true, 'clan con solicitud: queda pendiente');
  r = await post('/api/clan/mine', auth(me));
  check(r.data.clan.requests.length === 1 && r.data.clan.requests[0].name === 'Rival', 'el líder ve la solicitud');
  await post('/api/clan/answer', { ...auth(me), name: 'Rival', accept: true });
  r = await post('/api/clan/view', { ...auth(rival), id: clanId });
  check(r.data.clan.members === 3 && r.data.clan.myRole === 'member', 'solicitud aceptada: 3 miembros');
  check((await post('/api/clan/kick', { ...auth(rival), name: 'Amiga' })).status === 403, 'un miembro no puede expulsar');
  await post('/api/clan/role', { ...auth(me), name: 'Amiga', role: 'coleader' });
  r = await post('/api/clan/kick', { ...auth(amiga), name: 'Rival' });
  check(r.status === 200, 'un colíder puede expulsar miembros');
  check((await post('/api/clan/kick', { ...auth(amiga), name: 'Tester' })).status === 403, 'un colíder no puede expulsar al líder');
  r = await post('/api/clan/ranking', auth(me));
  const mineRow = r.data.top.find((c) => c.id === clanId);
  check(myBest === 0 || (mineRow && mineRow.points === myBest), `puntos del clan = suma de la semana (${mineRow ? mineRow.points : 0})`);
  await post('/api/clan/leave', auth(me));
  r = await post('/api/profile', auth(amiga));
  check(r.data.clan && r.data.clan.role === 'leader', 'si el líder se va, el colíder pasa a ser líder');
  r = await post('/api/clan/leave', auth(amiga));
  check(r.data.dissolved === true, 'si se va el último, el clan se disuelve');

  console.log('Panel de administración:');
  const { totpAt } = require('../lib/admin.js');
  const { base32Decode } = require('../lib/admin.js');
  const code = () => totpAt(base32Decode(ADMIN.secret), Math.floor(Date.now() / 30000));
  const apost = async (p, body, cookie) => {
    const res = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body || {}) });
    return { status: res.status, data: await res.json(), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  r = await apost('/api/admin/status');
  check(r.data.enabled === true && r.data.logged === false, 'panel encendido y sin sesión');
  check((await apost('/api/admin/stats')).status === 401, 'sin entrar no se ven las estadísticas');
  check((await apost('/api/admin/login', { password: ADMIN.password, code: '000000' })).status === 401, 'clave buena + código malo = rechazado');
  check((await apost('/api/admin/login', { password: 'otra-clave-larga-xx', code: code() })).status === 401, 'código bueno + clave mala = rechazado');
  r = await apost('/api/admin/login', { password: ADMIN.password, code: code() });
  const ck = r.cookie;
  check(r.status === 200 && /^serp_admin=[a-f0-9]{64}$/.test(ck), 'clave + código correctos: entra (cookie segura)');
  check((await apost('/api/admin/login', { password: ADMIN.password, code: code() })).status === 401, 'el mismo código no sirve dos veces');
  r = await apost('/api/admin/stats', {}, ck);
  check(r.status === 200 && r.data.players.total >= 3 && r.data.games.total > 0 && Array.isArray(r.data.countries), `estadísticas (${r.data.players.total} jugadores, ${r.data.games.total} partidas)`);
  r = await apost('/api/admin/players', { q: 'rival' }, ck);
  const rid = r.data.players[0] && r.data.players[0].id;
  check(r.data.players.length === 1 && r.data.players[0].name === 'Rival', 'buscar jugador por nombre');
  r = await apost('/api/admin/player/rename', { id: rid, name: 'Rival Dos' }, ck);
  check(r.status === 200 && (await post('/api/check-name', { name: 'Rival Dos' })).data.ok === false, 'cambiar el nombre de un jugador');
  check((await apost('/api/admin/player/delete', { id: rid, confirm: 'otro' }, ck)).status === 400, 'borrar pide confirmar el nombre');
  r = await apost('/api/admin/audit', {}, ck);
  check(r.data.entries.some((e) => e.action === 'login_fallido') && r.data.entries.some((e) => e.action === 'jugador_rename'),
    'todo queda en el registro de auditoría');
  r = await apost('/api/admin/players', { q: 'tester' }, ck);
  const tid = r.data.players.find((x) => x.name === 'Tester').id;
  check((await apost('/api/admin/player/scraps', { id: tid, amount: 300 }, ck)).status === 200, 'el admin puede dar recortes');
  await apost('/api/admin/logout-all', {}, ck);
  check((await apost('/api/admin/stats', {}, ck)).status === 401, 'cerrar sesión en todos lados');
  for (let i = 0; i < 5; i++) await apost('/api/admin/login', { password: 'mala-mala-mala-1', code: '123456' });
  await sleep(30000 - (Date.now() % 30000) + 50);       // esperar un código nuevo
  r = await apost('/api/admin/login', { password: ADMIN.password, code: code() });
  check(r.status === 429, '5 intentos fallidos bloquean el panel (aunque luego pongas todo bien)');

  console.log('Borrar cuenta:');
  check((await post('/api/account/delete', { ...auth(amiga), confirm: 'otra' })).status === 400, 'pide escribir tu nombre');
  r = await post('/api/account/delete', { ...auth(amiga), confirm: 'amiga' });
  check(r.status === 200 && (await post('/api/profile', auth(amiga))).status === 401, 'cuenta borrada');
  r = await post('/api/friends', auth(me));
  check(!r.data.friends.some((f) => f.name === 'Amiga') && (await post('/api/check-name', { name: 'Amiga' })).data.ok,
    'desaparece de amigos y el nombre queda libre');
}

async function fase3(me) {
  const auth = { playerId: me.playerId, key: me.key };
  const { xpForGame } = require('../lib/progreso.js');

  console.log('Experiencia y misiones:');
  let prof = (await post('/api/profile', auth)).data.progress;
  check(prof && prof.xp > 0 && prof.level >= 1 && prof.missions.total === 3, `experiencia y nivel en el perfil (xp ${prof && prof.xp}, nivel ${prof && prof.level})`);
  const m1 = (await post('/api/missions', auth)).data;
  const m2 = (await post('/api/missions', auth)).data;
  check(m1.list.length === 3 && new Set(m1.list.map((m) => m.kind)).size === 3 &&
    m1.list.map((m) => m.tier).join() === 'easy,medium,hard', '3 misiones distintas: fácil, media y difícil');
  check(JSON.stringify(m1.list) === JSON.stringify(m2.list), 'las misiones del día no cambian al volver a pedirlas');
  const g = await playAndFinish(me, { mode: 'comp' });
  check(g.status === 200 && g.data.progress && g.data.progress.gameXp === xpForGame(g.data.score),
    `la experiencia sale de los puntos revisados por el servidor (+${g.data.progress && g.data.progress.gameXp})`);
  const m3 = (await post('/api/missions', auth)).data;
  // Avance esperado de cada misión con esta partida (misma regla que el servidor)
  const gd = g.data;
  const expect = (m) => {
    if (m.done) return m.progress;
    const add = { games: 1, eat: gd.eaten, gold: gd.golds, power: gd.powers, comp: 1, scoresum: gd.score, daily: 0,
      portal: gd.portals, tiempo: 0 }[m.kind];
    if (add !== undefined) return Math.min(m.target, m.progress + add);
    const v = { score1: gd.score, len1: gd.length, time1: null, combo: gd.maxCombo }[m.kind];
    return v === null ? null : Math.min(m.target, Math.max(m.progress, v));
  };
  const okAdv = m1.list.every((m, i) => { const e = expect(m); return e === null ? m3.list[i].progress >= m.progress : m3.list[i].progress === e; });
  if (!okAdv) console.log(JSON.stringify({ m1: m1.list.map((m) => [m.kind, m.progress]), m3: m3.list.map((m) => [m.kind, m.progress]), gd }));
  check(okAdv, 'cada misión avanza justo lo que debe con la partida');
  check(m3.list.every((m) => m.progress <= m.target && (m.done === (m.progress >= m.target))), 'el avance nunca pasa la meta');
  const prof2 = (await post('/api/profile', auth)).data.progress;
  check(prof2.xp === prof.xp + g.data.progress.xp, 'la experiencia se suma');

  console.log('Tienda de gorros:');
  let shop = (await post('/api/shop', auth)).data;
  check(shop.hats.length >= 20 && shop.hats.filter((h) => h.season).length === 2, `catálogo con ${shop.hats.length} gorros (2 de temporada)`);
  const have = shop.scraps;
  check(have >= 100, `recortes en la cuenta (${have})`);
  let r = await post('/api/shop/buy', { ...auth, id: 'papel' });
  check(r.status === 200 && r.data.scraps === have - 50 && r.data.hat === 'papel', 'comprar un gorro descuenta recortes y te lo pone');
  check((await post('/api/shop/buy', { ...auth, id: 'papel' })).status === 400, 'no se puede comprar dos veces');
  check((await post('/api/shop/buy', { ...auth, id: 'corona' })).status === 400, 'los gorros con nivel alto piden ese nivel');
  check((await post('/api/shop/buy', { ...auth, id: 'laurel' })).status === 400, 'los gorros de temporada no se venden');
  check((await post('/api/shop/equip', { ...auth, id: 'copa' })).status === 400, 'no te puedes poner un gorro que no tienes');
  check((await post('/api/shop/equip', { ...auth, id: null })).data.hat === null, 'quitarse el gorro');
  await post('/api/shop/equip', { ...auth, id: 'papel' });
  r = await post('/api/player', { ...auth, name: 'Rival Dos' });
  const pub = await post('/api/player', { ...auth, name: 'Tester' });
  check(pub.data.hat === 'papel' && pub.data.level >= 1, 'el perfil muestra nivel y gorro');

  console.log('Estadísticas y temporada:');
  const st = (await post('/api/stats', auth)).data;
  check(st.stats.games >= 1 && st.stats.maxLen >= 1 && st.stats.byMode.comp >= 1 && st.stats.hatsBought === 1, `estadísticas (${st.stats.games} partidas, largo máx. ${st.stats.maxLen})`);
  const se = (await post('/api/season', auth)).data;
  check(/^\d{4}-\d{2}$/.test(se.key) && se.endsInMs > 0 && se.tiers.length === 6, `temporada ${se.name}`);
  check(se.points > 0 && se.rank >= 1 && se.top.some((t) => t.name === 'Tester'), `puntos de temporada = experiencia del mes (${se.points}, puesto ${se.rank})`);
}

async function fase4(me) {
  const auth = { playerId: me.playerId, key: me.key };

  console.log('Contrarreloj:');
  let s = await post('/api/start', { ...auth, mode: 'tiempo' });
  check(s.status === 200 && s.data.mode === 'tiempo', 'empezar una partida de contrarreloj');
  let run = playBot(s.data.seed, 30, false);
  await sleep(run.ms + 150);
  let r = await post('/api/finish', { ...auth, sessionId: s.data.sessionId, inputs: run.inputs, ticks: run.ticks });
  check(r.status === 400, 'contrarreloj: no se puede terminar antes de tiempo si sigues vivo');
  const g = await playAndFinish(me, { mode: 'tiempo' }, 60, true);
  check(g.status === 200 && g.data.mode === 'tiempo' && g.data.timeUp === false, `contrarreloj: chocar antes del final sí vale (${g.data && g.data.score} pts)`);
  const rk = await (await fetch(BASE + '/api/ranking?mode=tiempo&region=CO&me=Tester')).json();
  check(rk.mode === 'tiempo' && (g.data.score === 0 || rk.world.top.some((t) => t.name === 'Tester')), 'ranking propio del contrarreloj');
  const prof = (await post('/api/profile', auth)).data;
  check(prof.best.tiempo === g.data.best, 'récord de contrarreloj en el perfil');

  console.log('Combos y portales:');
  check(typeof g.data.maxCombo === 'number' && typeof g.data.portals === 'number', 'el servidor calcula combo y portales');
  const C = Core.createGame(7);
  let portals = 0; for (const v of C.grid) if (v === Core.PORTAL) portals++;
  check(portals === Core.CONFIG.PORTAL_PAIRS * 2, `${portals} portales en el mapa`);

  console.log('Repeticiones:');
  r = await fetch(BASE + '/api/replay?mode=comp&name=Tester');
  const rep = await r.json();
  check(r.status === 200 && Array.isArray(rep.inputs) && rep.score > 0, `se guarda la repetición del récord (${rep.score} pts)`);
  const again = Core.replay(rep.seed, rep.inputs, rep.ticks);
  check(again.ok && again.score === rep.score, 'la repetición da exactamente el mismo puntaje');
  check((await fetch(BASE + '/api/replay?mode=comp&name=NoExiste')).status === 404, 'jugador sin repetición: 404');
  const rkc = await (await fetch(BASE + '/api/ranking?mode=comp&region=CO')).json();
  check(rkc.world.top.find((t) => t.name === 'Tester').replay === true, 'el ranking marca quién tiene repetición (botón ▶)');

  console.log('Colores en la tienda:');
  const shop = (await post('/api/shop', auth)).data;
  check(shop.hats.length >= 40, `${shop.hats.length} gorros en la tienda`);
  r = await post('/api/shop/buy-skin', { ...auth, id: 'mango' });
  check(r.status === 200 && r.data.skin === 'mango', 'comprar un color con recortes');
  check((await post('/api/shop/buy-skin', { ...auth, id: 'mango' })).status === 400, 'no se compra dos veces');
  check((await post('/api/shop/buy-skin', { ...auth, id: 'galaxia' })).status === 400, 'colores con nivel alto piden ese nivel');
  check((await post('/api/shop/buy-skin', { ...auth, id: 'clasica' })).status === 404, 'los colores de logros no se venden');
  check((await post('/api/shop/equip-skin', { ...auth, id: 'noche' })).status === 400, 'no te puedes poner un color bloqueado');
  check((await post('/api/shop/equip-skin', { ...auth, id: 'clasica' })).data.skin === 'clasica', 'cambiar de color');
  const pub = (await post('/api/player', { ...auth, name: 'Tester' })).data;
  check(pub.skin === 'clasica', 'el perfil muestra tu color');
}

(async () => {
  // 1. Determinismo
  console.log('Lógica:');
  const a = playBot(12345, 3000), b = Core.replay(12345, a.inputs, a.ticks);
  check(b.ok && b.score === a.score, `replay determinista (puntaje ${a.score})`);
  check(Core.createGame(1).grid.join() !== Core.createGame(2).grid.join(), 'semillas distintas = mundos distintos');

  // Poderes (pruebas directas del núcleo)
  console.log('Poderes:');
  const { W } = Core.CONFIG;
  const ahead = (g) => { const [x, y] = Core.headXY(g); return y * W + ((x + 1) % W); };
  let g = Core.createGame(7);
  g.grid[ahead(g)] = Core.SHIELD; Core.step(g);
  check(g.fx.shield === 1 && g.powers === 1, 'agarrar escudo lo activa');
  g.grid[ahead(g)] = Core.ROCK; Core.step(g);
  check(g.alive && g.fx.shield === 0 && g.events.some((e) => e.t === 'shield'), 'el escudo rompe una caja y se gasta');
  g.grid[ahead(g)] = Core.ROCK; Core.step(g);
  check(!g.alive, 'sin escudo la caja elimina');

  g = Core.createGame(8);
  g.grid[ahead(g)] = Core.DOUBLE; Core.step(g);
  const sc0 = g.score; g.grid[ahead(g)] = Core.FOOD; Core.step(g);
  check(g.score - sc0 === 20, 'x2 duplica los puntos (+20)');

  g = Core.createGame(9);
  g.grid[ahead(g)] = Core.MAGNET; Core.step(g);
  { const [x, y] = Core.headXY(g); g.grid[((y + 2) * W) + x + 1] = Core.FOOD; }
  const e0 = g.eaten; Core.step(g);
  check(g.eaten === e0 + 1 && g.events.some((e) => e.pulled), 'el imán atrae comida cercana');

  g = Core.createGame(10);
  const t0 = Core.tickMs(g); g.grid[ahead(g)] = Core.SLOW; Core.step(g);
  check(Core.tickMs(g) === t0 + Core.CONFIG.SLOW_EXTRA_MS, 'lento hace cada paso más largo');
  for (let i = 0; i < Core.CONFIG.SLOW_TICKS + 1; i++) { g.grid[ahead(g)] = Core.EMPTY; Core.step(g); }
  check(Core.tickMs(g) === t0, 'lento se acaba solo');

  // Pausas ganadas: 3 al empezar + 1 cada 3 minutos (máximo 10)
  console.log('Pausas:');
  check(Core.pausesAllowed(0) === 3 && Core.pausesAllowed(179999) === 3 && Core.pausesAllowed(180000) === 4,
    'empiezas con 3 y ganas la 4ª a los 3 minutos');
  check(Core.pausesAllowed(10 * 3600000) === 10, 'nunca más de 10 pausas');
  check(Core.validPauses([0, 0, 0]) && !Core.validPauses([0, 0, 0, 0]) && Core.validPauses([0, 0, 0, 180000]),
    'una pausa solo vale si ya estaba ganada');

  // Una partida larga con poderes se repite idéntica
  let found = null;
  for (let sd = 1; sd < 400 && !found; sd++) { const pl = playBot(sd, 1500); if (pl.powers >= 2) found = { sd, pl }; }
  const rp = found && Core.replay(found.sd, found.pl.inputs, found.pl.ticks);
  check(found && rp.ok && rp.score === found.pl.score && rp.powers === found.pl.powers,
    `repetición idéntica con poderes (${found ? found.pl.powers : 0} poderes, ${found ? found.pl.score : 0} pts)`);

  // Las pruebas usan su propio archivo temporal (nunca tocan tu ranking real en data/db.json)
  const os = require('os');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'serpentina-pruebas-'));
  const ADMIN = { password: 'clave-de-prueba-larga-123', secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP' };
  const env = { ...process.env, PORT, SLOW_MARGIN_MS: '1500', DATA_FILE: path.join(tmpDir, 'db.json'),
    ADMIN_PASSWORD: ADMIN.password, ADMIN_TOTP_SECRET: ADMIN.secret };
  if (process.env.MONGODB_URI) {                       // modo MongoDB: base de pruebas limpia
    env.MONGODB_DB = process.env.MONGODB_DB || 'serpentina_pruebas';
    const { MongoClient } = require('mongodb');
    const c = await MongoClient.connect(process.env.MONGODB_URI);
    await c.db(env.MONGODB_DB).dropDatabase(); await c.close();
    console.log(`(modo MongoDB: base ${env.MONGODB_DB})`);
  }
  // margen fijo corto para poder probar la "cámara lenta" sin esperar 20 s
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], { env });
  let srvLog = ''; srv.stdout.on('data', (d) => { srvLog += d; }); srv.stderr.on('data', (d) => { srvLog += d; });
  for (let i = 0; i < 60; i++) {                        // esperar a que el servidor esté listo
    try { if ((await fetch(BASE + '/api/ranking')).ok) break; } catch {}
    await sleep(250);
  }

  try {
    console.log('Servidor:');
    const reg = await post('/api/register', { name: 'Tester', region: 'CO' });
    check(reg.status === 200 && reg.data.key, 'registro con region');
    check(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(reg.data.recovery || ''), 'el registro entrega un código de recuperación');
    const dup = await post('/api/register', { name: 'tester' });
    check(dup.status === 409, 'nombre duplicado rechazado');
    const xss = await post('/api/register', { name: '<script>' });
    check(xss.status === 400, 'nombre con HTML rechazado');
    const chk = await post('/api/check-name', { name: 'Tester' });
    check(chk.data.ok === false, 'check-name detecta nombre tomado');
    const chk2 = await post('/api/check-name', { name: 'LibreNombre' });
    check(chk2.data.ok === true, 'check-name acepta nombre libre');
    const me = reg.data;

    // Trampa 1: enviar de inmediato (demasiado rápido)
    let s = (await post('/api/start', { playerId: me.playerId, key: me.key })).data;
    let run = playBot(s.seed, 150);
    let r = await post('/api/finish', { ...me, sessionId: s.sessionId, ...run });
    check(r.status === 400, 'partida "acelerada" rechazada');

    // Trampa 2: reusar la sesión
    r = await post('/api/finish', { ...me, sessionId: s.sessionId, ...run });
    check(r.status === 400, 'sesión reutilizada rechazada');

    // Trampa 3: clave falsa
    r = await post('/api/start', { playerId: me.playerId, key: 'a'.repeat(64) });
    check(r.status === 401, 'clave falsa rechazada');

    // Trampa 4: movimientos inventados / giro de 180°
    s = (await post('/api/start', { playerId: me.playerId, key: me.key })).data;
    r = await post('/api/finish', { ...me, sessionId: s.sessionId, ticks: 10, inputs: [[2, 2]] });
    check(r.status === 400, 'giro imposible rechazado');

    // Trampa 5: enviar puntaje directo (se ignora)
    s = (await post('/api/start', { playerId: me.playerId, key: me.key })).data;
    run = playBot(s.seed, 60);
    await sleep(run.ms + 200);
    r = await post('/api/finish', { ...me, sessionId: s.sessionId, inputs: run.inputs, ticks: run.ticks, score: 999999 });
    check(r.status === 200 && r.data.score === run.score, `puntaje lo calcula el servidor (${r.data.score}, no 999999)`);

    // Pausas: más de 3 o con datos raros se rechazan
    s = (await post('/api/start', { playerId: me.playerId, key: me.key })).data;
    run = playBot(s.seed, 40);
    await sleep(run.ms + 200);
    r = await post('/api/finish', { ...me, sessionId: s.sessionId, inputs: run.inputs, ticks: run.ticks, pauses: [1, 2, 3, 4] });
    check(r.status === 400, 'una 4ª pausa sin haberla ganado se rechaza');
    s = (await post('/api/start', { playerId: me.playerId, key: me.key })).data;
    run = playBot(s.seed, 40);
    await sleep(run.ms + 200);
    r = await post('/api/finish', { ...me, sessionId: s.sessionId, inputs: run.inputs, ticks: run.ticks, pauses: ['x'] });
    check(r.status === 400, 'pausa con datos raros rechazada');

    // ---------- Trucos tipo Cheat Engine / celular rooteado ----------
    console.log('Trucos (Cheat Engine, root):');
    // a) Invencibilidad: el truco deja seguir jugando tras chocar; en el mapa real ya había muerto
    // (el mundo da la vuelta: en algunos mapas ir recto nunca choca, así que se pide otro mapa)
    for (let k = 0; k < 30; k++) {
      s = (await post('/api/start', { playerId: me.playerId, key: me.key })).data;
      const g = Core.createGame(s.seed);
      while (g.alive && g.tick < 3000) Core.step(g);
      if (!g.alive) { run = { inputs: [], ticks: g.tick + 30, ms: g.elapsedMs }; break; }
    }
    await sleep(run.ms + 200);
    r = await post('/api/finish', { ...me, sessionId: s.sessionId, inputs: run.inputs, ticks: run.ticks });
    check(r.status === 400, 'invencibilidad (seguir vivo tras chocar) rechazada');
    // b) Cámara lenta (speed hack hacia abajo): la partida dura mucho más de lo normal
    s = (await post('/api/start', { playerId: me.playerId, key: me.key })).data;
    run = playBot(s.seed, 40);
    await sleep(run.ms * 1.15 + 2500);
    r = await post('/api/finish', { ...me, sessionId: s.sessionId, inputs: run.inputs, ticks: run.ticks });
    check(r.status === 400, 'cámara lenta rechazada');
    // c) Puntaje editado en memoria: el servidor lo ignora (ya probado arriba con 999999)

    // Partida legítima más larga (con una pausa registrada)
    s = (await post('/api/start', { playerId: me.playerId, key: me.key })).data;
    run = playBot(s.seed, 160);
    await sleep(run.ms + 200);
    r = await post('/api/finish', { ...me, sessionId: s.sessionId, inputs: run.inputs, ticks: run.ticks, pauses: [Math.floor(run.ticks / 2)] });
    check(r.status === 200 && r.data.score === run.score && run.score > 0, `partida legítima con pausa aceptada (${run.score} pts)`);
    check(Number.isInteger(r.data.eaten) && Number.isInteger(r.data.golds) && r.data.record === true, 'devuelve estadísticas (comidas, estrellas, récord)');
    check(r.data.ranks.world === 1 && r.data.ranks.country === 1 && r.data.mode === 'comp', 'devuelve puesto mundial y del país');

    const lb = await (await fetch(BASE + '/api/leaderboard?region=CO')).json();
    check(lb.global.length === 1 && lb.global[0].name === 'Tester', 'top mundial actualizado');
    check(lb.regional.length === 1 && lb.regional[0].region === 'CO', 'top regional filtra por pais');
    const lbOther = await (await fetch(BASE + '/api/leaderboard?region=MX')).json();
    check(lbOther.regional.length === 0, 'top regional de otro pais queda vacio');

    // ---------- Pantalla de ranking (Top 50 + tu puesto) ----------
    console.log('Ranking:');
    const rk = await (await fetch(BASE + '/api/ranking?mode=comp&region=CO&me=tester')).json();
    check(rk.world.top[0].name === 'Tester' && rk.world.rank === 1 && rk.world.total === 1, 'ranking mundial con tu puesto');
    check(rk.country.top.length === 1 && rk.country.rank === 1, 'ranking del país con tu puesto');
    const rkL = await (await fetch(BASE + '/api/ranking?mode=libre&region=CO&me=Tester')).json();
    check(rkL.world.top.length === 0 && rkL.world.rank === null, 'el ranking libre es aparte (vacío)');

    // ---------- Modo libre ----------
    console.log('Modo libre:');
    s = (await post('/api/start', { playerId: me.playerId, key: me.key, mode: 'libre' })).data;
    check(s.mode === 'libre', 'se puede iniciar el modo libre');
    run = playBot(s.seed, 120);
    await sleep(run.ms + 200);
    const manyPauses = Array.from({ length: 12 }, (_, i) => i + 1);    // 12 pausas al empezar: en competitivo sería trampa
    r = await post('/api/finish', { ...me, sessionId: s.sessionId, inputs: run.inputs, ticks: run.ticks, pauses: manyPauses });
    check(r.status === 200 && r.data.mode === 'libre' && r.data.score === run.score, `pausas ilimitadas aceptadas en libre (${run.score} pts)`);
    const rkL2 = await (await fetch(BASE + '/api/ranking?mode=libre&region=CO&me=Tester')).json();
    const rkC2 = await (await fetch(BASE + '/api/ranking?mode=comp&region=CO&me=Tester')).json();
    check(run.score === 0 || (rkL2.world.top[0].name === 'Tester' && rkL2.world.top[0].score === run.score),
      'el puntaje libre va a su propio ranking');
    check(rkC2.world.top[0].score === rk.world.top[0].score, 'jugar en libre no cambia tu récord competitivo');

    // ---------- Código de recuperación (entrar desde otro equipo) ----------
    console.log('Recuperar cuenta:');
    const bad = await post('/api/recover', { name: 'Tester', code: 'AAAA-AAAA' });
    check(bad.status === 401, 'código equivocado rechazado');
    const rec = await post('/api/recover', { name: 'tester', code: reg.data.recovery.toLowerCase().replace('-', ' ') });
    check(rec.status === 200 && rec.data.playerId === me.playerId && rec.data.key !== me.key, 'con nombre + código entras en otro equipo');
    const other = { playerId: rec.data.playerId, key: rec.data.key };
    check((await post('/api/profile', other)).status === 200 && (await post('/api/profile', me)).status === 200,
      'los dos equipos siguen con sesión');
    await post('/api/logout', other);
    check((await post('/api/profile', other)).status === 401 && (await post('/api/profile', me)).status === 200,
      'cerrar sesión en un equipo no afecta al otro');
    const nc = await post('/api/recovery/new', me);
    const oldAgain = await post('/api/recover', { name: 'Tester', code: reg.data.recovery });
    const newOk = await post('/api/recover', { name: 'Tester', code: nc.data.recovery });
    check(oldAgain.status === 401 && newOk.status === 200, 'un código nuevo reemplaza al anterior');
    for (let i = 0; i < 5; i++) await post('/api/recover', { name: 'Tester', code: 'ZZZZ-ZZZZ' });
    const locked = await post('/api/recover', { name: 'Tester', code: nc.data.recovery });
    check(locked.status === 429, 'muchos intentos fallidos bloquean por un rato');

    // ---------- Reto del día ----------
    console.log('Reto del día:');
    const reg2 = (await post('/api/register', { name: 'Rival', region: 'MX' })).data;
    const d1 = (await post('/api/start', { playerId: me.playerId, key: me.key, mode: 'daily' })).data;
    const d2 = (await post('/api/start', { playerId: reg2.playerId, key: reg2.key, mode: 'daily' })).data;
    check(d1.mode === 'daily' && d1.seed === d2.seed, 'todos juegan el mismo mapa hoy');
    check(d1.triesLeft === 2, 'el intento se descuenta al empezar');
    run = playBot(d1.seed, 160);
    await sleep(run.ms + 200);
    r = await post('/api/finish', { ...me, sessionId: d1.sessionId, inputs: run.inputs, ticks: run.ticks });
    check(r.status === 200 && r.data.daily && r.data.best === run.score && r.data.daily.triesLeft === 2, `reto verificado (${run.score} pts)`);
    check(r.data.newAchievements.includes('retador'), 'logro "Retador" otorgado por el servidor');
    await post('/api/start', { playerId: me.playerId, key: me.key, mode: 'daily' });
    await post('/api/start', { playerId: me.playerId, key: me.key, mode: 'daily' });
    const d4 = await post('/api/start', { playerId: me.playerId, key: me.key, mode: 'daily' });
    check(d4.status === 403, 'cuarto intento del día rechazado');
    const prof = (await post('/api/profile', { playerId: me.playerId, key: me.key })).data;
    check(prof.daily.triesLeft === 0 && prof.achievements.retador, 'perfil con intentos y logros');
    const lbD = await (await fetch(BASE + '/api/leaderboard?region=CO')).json();
    const rkD = await (await fetch(BASE + '/api/ranking?mode=daily&region=CO&me=Tester')).json();
    check(run.score === 0 || (lbD.daily.top[0] && lbD.daily.top[0].name === 'Tester' && rkD.world.rank === 1 && rkD.country.rank === 1),
      'ranking del reto de hoy (mundo y país)');
    const pe = (await post('/api/profile', { playerId: me.playerId, key: me.key, region: 'PE' })).data;
    const lbPE = await (await fetch(BASE + '/api/leaderboard?region=PE')).json();
    check(pe.region === 'CO' && !lbPE.regional.some((x) => x.name === 'Tester'), 'el país queda fijo: no se puede saltar a otro ranking');
    const free = (await post('/api/start', { playerId: me.playerId, key: me.key })).data;
    check(free.seed !== d1.seed, 'la partida competitiva usa otro mapa');

    await fase2(me, reg2, ADMIN);
    await fase3(me);
    await fase4(me);

    const trav = await fetch(BASE + '/..%2Fserver.js');
    check(trav.status === 403 || trav.status === 404, 'no se puede leer server.js desde la web');
  } catch (e) {
    console.error(e); fail++;
  } finally {
    srv.kill();
    await new Promise((r) => setTimeout(r, 400));          // dar tiempo a que guarde
    if (process.env.KEEP_DATA) { try { fs.copyFileSync(path.join(tmpDir, 'db.json'), process.env.KEEP_DATA); } catch {} }
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (fail) console.log('--- registro del servidor ---\n' + srvLog.slice(-3000));
  }
  console.log(`\n${pass} OK, ${fail} fallos`);
  process.exit(fail ? 1 : 0);
})();
