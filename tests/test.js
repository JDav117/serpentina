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
function playBot(seed, maxTicks) {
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
  return { inputs, ticks: g.tick, score: g.score, ms: g.elapsedMs, alive: g.alive, powers: g.powers };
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
  const env = { ...process.env, PORT, SLOW_MARGIN_MS: '1500', DATA_FILE: path.join(tmpDir, 'db.json') };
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
    s = (await post('/api/start', { playerId: me.playerId, key: me.key })).data;
    { const g = Core.createGame(s.seed); while (g.alive) Core.step(g); run = { inputs: [], ticks: g.tick + 30, ms: g.elapsedMs }; }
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
