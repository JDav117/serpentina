/*
 * snake-core.js — Lógica del juego 100% determinista.
 * La usan el navegador (para jugar) y el servidor (para REPETIR la partida
 * y calcular el puntaje real). El cliente nunca envía su puntaje: envía sus
 * movimientos y el servidor los vuelve a jugar con este mismo archivo.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SnakeCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CONFIG = Object.freeze({
    W: 320,            // ancho del mundo (celdas)  -> el mundo "da la vuelta"
    H: 320,            // alto del mundo (celdas)
    FOOD: 900,         // comida simultánea en el mundo
    GOLD_CHANCE: 0.07, // probabilidad de comida dorada
    ROCK_CLUSTERS: 260,
    POWERS: 80,        // poderes simultáneos en el mundo
    START_LEN: 5,
    BASE_MS: 125,      // velocidad inicial (ms por paso)
    MIN_MS: 55,        // velocidad máxima
    SPEEDUP_EVERY: 4,  // cada N comidas acelera
    SPEEDUP_MS: 2,
    MAGNET_TICKS: 80,  // imán: atrae comida cercana durante N pasos
    MAGNET_RADIUS: 2,
    SLOW_TICKS: 90,    // lento: va más despacio durante N pasos
    SLOW_EXTRA_MS: 40,
    DOUBLE_TICKS: 110, // x2: puntos dobles durante N pasos
    MAX_TICKS: 400000, // límite de seguridad (~6+ horas)
    // Pausas: 3 al empezar + 1 extra cada 3 minutos de juego (máximo 10), de 60 s cada una
    PAUSES_START: 3,
    PAUSE_EVERY_MS: 180000,
    PAUSES_MAX: 10,
    PAUSE_MAX_MS: 60000,
    // Combos: comer otra vez antes de COMBO_TICKS pasos sube el combo (máx. 5): +5 puntos por nivel
    COMBO_TICKS: 25,
    COMBO_MAX: 5,
    COMBO_BONUS: 5,
    // Portales: pares que te sacan por el otro lado, en la misma dirección
    PORTAL_PAIRS: 40,
    // Contrarreloj: 2 minutos de juego; cada bocado dorado da 3 s más (máximo 5 minutos)
    TIME_MS: 120000,
    TIME_GOLD_MS: 3000,
    TIME_MAX_MS: 300000,
  });

  // Cuántas pausas tienes ganadas tras jugar "ms" milisegundos (tiempo de juego)
  function pausesAllowed(ms) {
    return Math.min(CONFIG.PAUSES_MAX, CONFIG.PAUSES_START + Math.floor(ms / CONFIG.PAUSE_EVERY_MS));
  }
  // La pausa número k (desde 0) solo vale si ya estaba ganada en ese momento
  function validPauses(pauseMs) {
    if (!Array.isArray(pauseMs) || pauseMs.length > CONFIG.PAUSES_MAX) return false;
    return pauseMs.every((ms, k) => typeof ms === 'number' && k < pausesAllowed(ms));
  }

  const EMPTY = 0, SNAKE = 1, ROCK = 2, FOOD = 3, GOLD = 4;
  const MAGNET = 5, SHIELD = 6, SLOW = 7, DOUBLE = 8, PORTAL = 9;
  const isPower = (v) => v >= MAGNET && v <= DOUBLE;
  const DX = [1, 0, -1, 0]; // 0 der, 1 abajo, 2 izq, 3 arriba
  const DY = [0, 1, 0, -1];

  // PRNG determinista (mulberry32)
  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createGame(seed) {
    const { W, H } = CONFIG;
    const N = W * H;
    const rand = makeRng(seed);
    const grid = new Uint8Array(N);
    const cx = W >> 1, cy = H >> 1;

    // Cajas (obstáculos) en grupos, lejos del punto de inicio
    for (let i = 0; i < CONFIG.ROCK_CLUSTERS; i++) {
      let x = Math.floor(rand() * W), y = Math.floor(rand() * H);
      const size = 3 + Math.floor(rand() * 10);
      for (let k = 0; k < size; k++) {
        const wx = ((x % W) + W) % W, wy = ((y % H) + H) % H;
        const far = Math.abs(wx - cx) > 14 || Math.abs(wy - cy) > 10;
        if (far) grid[wy * W + wx] = ROCK;
        const d = Math.floor(rand() * 4);
        x += DX[d]; y += DY[d];
      }
    }

    // Portales: en pares, con espacio libre alrededor y lejos del inicio
    const portalTo = new Map(), portalPair = new Map();
    const freeAround = (x, y) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (grid[(((y + dy) % H) + H) % H * W + (((x + dx) % W) + W) % W] !== EMPTY) return false;
      }
      return true;
    };
    const pickPortal = () => {
      for (let tries = 0; tries < 200; tries++) {
        const x = Math.floor(rand() * W), y = Math.floor(rand() * H);
        const far = Math.abs(x - cx) > 20 || Math.abs(y - cy) > 14;
        if (far && freeAround(x, y)) return y * W + x;
      }
      return -1;
    };
    for (let p = 0; p < CONFIG.PORTAL_PAIRS; p++) {
      const a = pickPortal(); if (a < 0) break;
      grid[a] = PORTAL;
      const b = pickPortal(); if (b < 0) { grid[a] = EMPTY; break; }
      grid[b] = PORTAL;
      portalTo.set(a, b); portalTo.set(b, a); portalPair.set(a, p); portalPair.set(b, p);
    }

    // Serpiente (buffer circular)
    const body = new Int32Array(N);
    let len = 0;
    for (let i = CONFIG.START_LEN - 1; i >= 0; i--) {
      const idx = cy * W + (cx - i);
      body[len++] = idx;
      grid[idx] = SNAKE;
    }

    const s = {
      seed: seed >>> 0, rand, grid, body,
      tail: 0, len, head: len - 1,
      dir: 0, grow: 0, alive: true,
      tick: 0, score: 0, eaten: 0, golds: 0, powers: 0,
      combo: 0, maxCombo: 0, lastEatTick: -1000, comboTick: -1, portals: 0,
      portalTo, portalPair,
      fx: { magnet: 0, shield: 0, slow: 0, double: 0 }, // poderes activos
      elapsedMs: 0,            // tiempo mínimo real que debe durar la partida
      events: [],              // lo que pasó en el último paso (para efectos)
      lastEvent: null,         // 'eat' | 'gold' | 'power' | 'shield' | 'dead'
    };

    for (let i = 0; i < CONFIG.FOOD; i++) spawnFood(s);
    for (let i = 0; i < CONFIG.POWERS; i++) spawnPower(s);
    return s;
  }

  function randomEmpty(s) {
    const { W, H } = CONFIG;
    for (let tries = 0; tries < 1000; tries++) {
      const idx = Math.floor(s.rand() * W * H);
      if (s.grid[idx] === EMPTY) return idx;
    }
    return -1;
  }
  function spawnFood(s) {
    const idx = randomEmpty(s);
    if (idx >= 0) s.grid[idx] = s.rand() < CONFIG.GOLD_CHANCE ? GOLD : FOOD;
  }
  function spawnPower(s) {
    const idx = randomEmpty(s);
    if (idx < 0) return;
    const r = s.rand();
    s.grid[idx] = r < 0.3 ? MAGNET : r < 0.5 ? SHIELD : r < 0.75 ? SLOW : DOUBLE;
  }

  // Velocidad base según lo que has comido
  function baseTickMs(eaten) {
    const steps = Math.floor(eaten / CONFIG.SPEEDUP_EVERY);
    return Math.max(CONFIG.MIN_MS, CONFIG.BASE_MS - steps * CONFIG.SPEEDUP_MS);
  }
  function tickMs(s) {
    return baseTickMs(s.eaten) + (s.fx.slow > 0 ? CONFIG.SLOW_EXTRA_MS : 0);
  }

  // Contrarreloj: tiempo de juego que le queda (los dorados suman tiempo)
  function timeLimitMs(s) { return Math.min(CONFIG.TIME_MAX_MS, CONFIG.TIME_MS + s.golds * CONFIG.TIME_GOLD_MS); }
  function timeLeftMs(s) { return Math.max(0, timeLimitMs(s) - s.elapsedMs); }

  // Cambia dirección. Devuelve true si se aceptó (no se puede girar 180°).
  function setDir(s, d) {
    if (!Number.isInteger(d) || d < 0 || d > 3) return false;
    if (d === s.dir || (d + 2) % 4 === s.dir) return false;
    s.dir = d;
    return true;
  }

  function headXY(s) {
    const idx = s.body[s.head];
    return [idx % CONFIG.W, (idx / CONFIG.W) | 0];
  }

  function eatFood(s, idx, cell, pulled) {
    const gold = cell === GOLD;
    // combo: sube una vez por paso si comes antes de que pasen COMBO_TICKS pasos
    if (s.comboTick !== s.tick) {
      s.combo = s.tick - s.lastEatTick <= CONFIG.COMBO_TICKS ? Math.min(CONFIG.COMBO_MAX, s.combo + 1) : 0;
      s.comboTick = s.tick;
      if (s.combo > s.maxCombo) s.maxCombo = s.combo;
    }
    s.lastEatTick = s.tick;
    const pts = ((gold ? 50 : 10) + s.combo * CONFIG.COMBO_BONUS) * (s.fx.double > 0 ? 2 : 1);
    s.grid[idx] = EMPTY;
    s.grow += gold ? 3 : 1;
    s.score += pts;
    s.eaten++;
    if (gold) s.golds++;
    s.events.push({ t: gold ? 'gold' : 'eat', i: idx, pts, pulled: !!pulled, combo: s.combo });
    spawnFood(s);
  }

  function takePower(s, idx, cell) {
    s.grid[idx] = EMPTY;
    s.powers++;
    if (cell === MAGNET) s.fx.magnet = CONFIG.MAGNET_TICKS;
    else if (cell === SHIELD) s.fx.shield = 1;
    else if (cell === SLOW) s.fx.slow = CONFIG.SLOW_TICKS;
    else if (cell === DOUBLE) s.fx.double = CONFIG.DOUBLE_TICKS;
    s.events.push({ t: 'power', i: idx, p: cell });
    spawnPower(s);
  }

  // Avanza un paso
  function step(s) {
    if (!s.alive) return;
    const { W, H } = CONFIG;
    const N = W * H;
    s.events = [];
    s.lastEvent = null;
    s.elapsedMs += tickMs(s);

    const [hx, hy] = headXY(s);
    let nx = (hx + DX[s.dir] + W) % W;
    let ny = (hy + DY[s.dir] + H) % H;
    let ni = ny * W + nx;
    let cell = s.grid[ni];

    s.tick++;
    // Portal: sales por el otro, una casilla más allá, en la misma dirección
    if (cell === PORTAL) {
      const out = s.portalTo.get(ni);
      const ox = out % W, oy = (out / W) | 0;
      const from = ni;
      nx = (ox + DX[s.dir] + W) % W; ny = (oy + DY[s.dir] + H) % H;
      ni = ny * W + nx; cell = s.grid[ni];
      s.portals++;
      s.events.push({ t: 'portal', i: from, o: out });
      if (cell === PORTAL) { s.alive = false; s.lastEvent = 'dead'; return; }
    }
    if (cell === ROCK) {
      if (s.fx.shield > 0) {           // el escudo rompe la caja
        s.fx.shield = 0;
        s.grid[ni] = EMPTY; cell = EMPTY;
        s.events.push({ t: 'shield', i: ni });
      } else {
        s.alive = false; s.lastEvent = 'dead'; return;
      }
    }

    if (cell === FOOD || cell === GOLD) eatFood(s, ni, cell, false);
    else if (isPower(cell)) takePower(s, ni, cell);

    // Chocar con el cuerpo (la punta de la cola sí se puede pisar si se va a mover)
    const tailCell = s.body[s.tail];
    if (s.grid[ni] === SNAKE && !(ni === tailCell && s.grow === 0)) {
      s.alive = false; s.lastEvent = 'dead'; return;
    }

    if (s.grow > 0) {
      s.grow--;
    } else {
      s.grid[tailCell] = EMPTY;
      s.tail = (s.tail + 1) % N;
      s.len--;
    }

    s.head = (s.head + 1) % N;
    s.body[s.head] = ni;
    s.grid[ni] = SNAKE;
    s.len++;

    // Imán: se come la comida que esté cerca de la cabeza
    if (s.fx.magnet > 0) {
      const R = CONFIG.MAGNET_RADIUS;
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          if (dx === 0 && dy === 0) continue;
          const idx = ((ny + dy + H) % H) * W + ((nx + dx + W) % W);
          const v = s.grid[idx];
          if (v === FOOD || v === GOLD) eatFood(s, idx, v, true);
        }
      }
    }

    if (s.fx.magnet > 0) s.fx.magnet--;
    if (s.fx.slow > 0) s.fx.slow--;
    if (s.fx.double > 0) s.fx.double--;
    if (s.events.length) s.lastEvent = s.events[0].t;
  }

  /*
   * Repite una partida completa (lo usa el servidor).
   * inputs: [[tick, dir], ...] — dirección aplicada ANTES del paso "tick".
   * ticks: número total de pasos jugados.
   */
  function replay(seed, inputs, ticks, marks, opts) {
    const timed = !!(opts && opts.timed);
    if (!Number.isInteger(ticks) || ticks < 1 || ticks > CONFIG.MAX_TICKS) {
      return { ok: false, error: 'ticks inválidos' };
    }
    if (!Array.isArray(inputs)) return { ok: false, error: 'inputs inválidos' };

    const s = createGame(seed);
    let k = 0, prevTick = -1;
    // marks: pasos en los que hubo pausa -> guardamos el tiempo de juego de cada una
    const markList = Array.isArray(marks) ? marks : [];
    const markMs = [];
    let m = 0;
    for (let t = 0; t < ticks; t++) {
      while (m < markList.length && markList[m] === t) { markMs.push(s.elapsedMs); m++; }
      if (!s.alive) return { ok: false, error: 'la serpiente ya estaba muerta' };
      if (k < inputs.length && inputs[k][0] === t) {
        const [it, d] = inputs[k];
        if (it <= prevTick) return { ok: false, error: 'inputs desordenados' };
        if (!setDir(s, d)) return { ok: false, error: 'giro inválido' };
        prevTick = it; k++;
      }
      step(s);
      // En contrarreloj la partida termina justo cuando se acaba el tiempo
      if (timed && s.alive && timeLeftMs(s) <= 0 && t + 1 < ticks) return { ok: false, error: 'siguió jugando después del tiempo' };
    }
    if (k !== inputs.length) return { ok: false, error: 'inputs sobrantes' };
    if (timed && s.alive && timeLeftMs(s) > 0) return { ok: false, error: 'terminó antes de tiempo' };
    while (m < markList.length && markList[m] === ticks) { markMs.push(s.elapsedMs); m++; }
    return {
      ok: true,
      score: s.score,
      length: s.len,
      eaten: s.eaten,
      golds: s.golds,
      powers: s.powers,
      alive: s.alive,
      minDurationMs: s.elapsedMs,
      markMs,
      maxCombo: s.maxCombo,
      portals: s.portals,
      timeUp: timed && s.alive,
    };
  }

  return { CONFIG, EMPTY, SNAKE, ROCK, FOOD, GOLD, MAGNET, SHIELD, SLOW, DOUBLE, PORTAL, isPower, DX, DY,
           createGame, step, setDir, tickMs, baseTickMs, headXY, replay, pausesAllowed, validPauses,
           timeLimitMs, timeLeftMs };
});
