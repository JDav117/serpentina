/* SERPENTINA — tutorial de la primera partida (6 pasos con dibujos animados) */
(() => {
  'use strict';
  const App = window.SerpApp;
  const { $, show } = App;
  App.extraScreens(['scrTutorial']);
  const T = (s) => (window.SerpI18n ? SerpI18n.t(s) : s);

  const STEPS = [
    { title: 'Muévete', text: 'Usa las flechas o WASD. En el celular desliza el dedo o usa las flechas en pantalla. Si llegas a un borde, sales por el otro lado.', draw: 'move' },
    { title: 'Come y crece', text: 'Bolita roja: +10. Estrella dorada: +50 y creces 3. Si comes seguido haces COMBO: cada bocado da más puntos (hasta +25).', draw: 'eat' },
    { title: 'Poderes', text: 'Imán: atrae la comida. Escudo: rompe una caja. Lento: te frena un rato. ×2: puntos dobles.', draw: 'powers' },
    { title: 'Cuidado', text: 'Las cajas de cartón y tu propio cuerpo te eliminan. Gira a tiempo.', draw: 'danger' },
    { title: 'Portales', text: 'Entra por un remolino y sales por el otro del mismo color, en la misma dirección.', draw: 'portal' },
    { title: 'Modos y pausas', text: 'Competitivo: pausas que se ganan jugando. Libre: pausas sin límite. Contrarreloj: 2 minutos, cada estrella suma 3 s. Reto del día: el mismo mapa para todos. P o Esc pausa.', draw: 'modes' },
  ];
  const COLS = ['#18c96b', '#ffd400', '#ff5fa2', '#2d5bff'];
  let idx = 0, done = null, raf = 0;
  const cv = $('tutoCanvas'), ctx = cv.getContext('2d');

  // ---------- dibujitos ----------
  function bead(x, y, r, col) {
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x + 3, y + 3, r + 2.5, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r + 2.5, 0, 7); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  function head(x, y, r, dir) {
    bead(x, y, r * 1.25, '#ffd400');
    const dx = Math.cos(dir), dy = Math.sin(dir);
    for (const s of [-1, 1]) {
      const ex = x + dx * r * 0.35 - dy * s * r * 0.5, ey = y + dy * r * 0.35 + dx * s * r * 0.5;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, r * 0.42, 0, 7); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#000'; ctx.stroke();
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(ex + dx * r * 0.15, ey + dy * r * 0.15, r * 0.2, 0, 7); ctx.fill();
    }
  }
  function snake(pts, r) {
    for (let i = 0; i < pts.length - 1; i++) bead(pts[i][0], pts[i][1], r, COLS[i % 4]);
    const a = pts[pts.length - 1], b = pts[pts.length - 2] || a;
    head(a[0], a[1], r, Math.atan2(a[1] - b[1], a[0] - b[0]));
  }
  function food(x, y, r) { bead(x, y, r, '#ff4b2b'); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.ellipse(x - r * .3, y - r * .35, r * .28, r * .17, -.6, 0, 7); ctx.fill(); }
  function star(x, y, r, rot) {
    const path = (ox, oy) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; ctx.lineTo(ox + Math.cos(a) * rr, oy + Math.sin(a) * rr); } ctx.closePath(); };
    ctx.fillStyle = '#000'; path(x + 3, y + 3); ctx.fill(); ctx.fillStyle = '#ffd400'; path(x, y); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#000'; ctx.stroke();
  }
  function box(x, y, s) {
    ctx.fillStyle = '#000'; ctx.fillRect(x + 4, y + 4, s, s);
    ctx.fillStyle = '#c8a27a'; ctx.fillRect(x, y, s, s); ctx.lineWidth = 2.5; ctx.strokeStyle = '#000'; ctx.strokeRect(x, y, s, s);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x + s * .42, y + 2, s * .16, s - 4);
  }
  function portal(x, y, r, col, t) {
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x + 3, y + 3, r + 1, 0, 7); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#000'; ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = '#fff';
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(x, y, r * (0.28 + k * 0.22), t + k * 2.1, t + k * 2.1 + 3.4); ctx.stroke(); }
  }
  function label(text, x, y, col, size = 16) {
    ctx.font = `${size}px "Bagel", system-ui`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#000';
    ctx.strokeText(text, x, y); ctx.fillStyle = col; ctx.fillText(text, x, y);
  }
  function key(x, y, ch, on) {
    ctx.fillStyle = '#000'; ctx.fillRect(x + 3, y + 3, 30, 30);
    ctx.fillStyle = on ? '#ffd400' : '#fff'; ctx.fillRect(x, y, 30, 30); ctx.lineWidth = 2.5; ctx.strokeStyle = '#000'; ctx.strokeRect(x, y, 30, 30);
    ctx.fillStyle = '#000'; ctx.font = '16px system-ui'; ctx.textAlign = 'center'; ctx.fillText(ch, x + 15, y + 21);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const t = now / 1000, W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#f3f6ff'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(45,91,255,.15)'; ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 16) { ctx.beginPath(); ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 16) { ctx.beginPath(); ctx.moveTo(0, y + .5); ctx.lineTo(W, y + .5); ctx.stroke(); }
    const k = STEPS[idx].draw;
    if (k === 'move') {
      const p = (t * 50) % 260, pts = []; for (let i = 0; i < 6; i++) pts.push([20 + p - (5 - i) * 18, 60]);
      snake(pts, 7);
      const kk = Math.floor(t * 1.5) % 4;
      key(230, 88, '▲', kk === 3); key(196, 118, '◀', kk === 2); key(230, 118, '▼', kk === 1); key(264, 118, '▶', kk === 0);
    } else if (k === 'eat') {
      const p = (t * 45) % 200, pts = []; for (let i = 0; i < 6; i++) pts.push([10 + p - (5 - i) * 18, 75]);
      for (const [fx, i] of [[110, 1], [150, 2], [190, 3]]) if (pts[5][0] < fx - 6) food(fx, 75, 9);
      if (pts[5][0] < 240) star(240, 75, 14, t);
      snake(pts, 7);
      const c = pts[5][0] > 190 ? 3 : pts[5][0] > 150 ? 2 : pts[5][0] > 110 ? 1 : 0;
      if (c) label('COMBO x' + c, 160, 32, '#ff5fa2', 18);
    } else if (k === 'powers') {
      const P = App.POWER_COLORS ? App.POWER_COLORS() : {};
      const list = Object.values(P);
      list.forEach((info, i) => {
        const x = 50 + i * 74, y = 60 + Math.sin(t * 3 + i) * 5;
        bead(x, y, 18, info.color);
        ctx.font = '20px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(info.icon || '', x, y + 7);
        ctx.fillStyle = '#000'; ctx.font = '13px system-ui'; ctx.fillText((info.name || '').replace(/[¡!]/g, ''), x, 115);
      });
    } else if (k === 'danger') {
      box(200, 50, 34); box(234, 50, 34); box(200, 84, 34);
      const p = Math.min(130, (t * 50) % 190), pts = []; for (let i = 0; i < 6; i++) pts.push([40 + p - (5 - i) * 18, 67]);
      snake(pts, 7);
      if (p >= 130) label('¡PUM!', 175, 40, '#ff4b2b', 24);
    } else if (k === 'portal') {
      portal(120, 75, 22, '#8a4bff', t * 2); portal(240, 75, 22, '#8a4bff', t * 2);
      const p = (t * 45) % 240;
      const pts = [];
      for (let i = 0; i < 6; i++) { const x = p - (5 - i) * 18; pts.push(x < 120 ? [x, 75] : [x + 120 + 4, 75]); }
      const vis = pts.filter((q) => (q[0] < 100 || q[0] > 256));
      if (vis.length > 1) snake(vis, 7);
      ctx.setLineDash([5, 6]); ctx.lineWidth = 2; ctx.strokeStyle = '#8a4bff';
      ctx.beginPath(); ctx.moveTo(140, 48); ctx.quadraticCurveTo(180, 15, 220, 48); ctx.stroke(); ctx.setLineDash([]);
    } else if (k === 'modes') {
      const M = [['trophy', '#ffd400'], ['balloon', '#18c96b'], ['stopwatch', '#ff8ad0'], ['calendar', '#38c6f4']];
      M.forEach(([, col], i) => {
        const x = 30 + i * 72, y = 40 + Math.sin(t * 2 + i) * 4;
        ctx.fillStyle = '#000'; ctx.fillRect(x + 4, y + 4, 56, 56); ctx.fillStyle = col; ctx.fillRect(x, y, 56, 56);
        ctx.lineWidth = 2.5; ctx.strokeStyle = '#000'; ctx.strokeRect(x, y, 56, 56);
      });
    }
  }
  // Íconos de los modos encima del canvas (los SVG no se dibujan en canvas)
  function renderStep() {
    const st = STEPS[idx];
    $('tutoStep').textContent = `${idx + 1} / ${STEPS.length}`;
    $('tutoTitle').textContent = T(st.title);
    $('tutoText').textContent = T(st.text);
    $('tutoNext').textContent = idx === STEPS.length - 1 ? T('¡A jugar!') : T('Siguiente');
    const dots = $('tutoDots'); dots.textContent = '';
    STEPS.forEach((_, i) => { const d = document.createElement('i'); if (i === idx) d.className = 'on'; dots.append(d); });
    const ov = $('tutoIcons'); if (ov) ov.remove();
    if (st.draw === 'modes') {
      const box = document.createElement('div'); box.id = 'tutoIcons'; box.className = 'tuto-icons';
      for (const id of ['trophy', 'balloon', 'stopwatch', 'calendar']) box.append(App.icon(id));
      cv.after(box);
    }
  }
  function finish() {
    cancelAnimationFrame(raf);
    try { localStorage.setItem('serpentina_tuto', '1'); } catch {}
    const f = done; done = null;
    (f || App.goHome)();
  }
  $('tutoNext').addEventListener('click', () => { if (idx < STEPS.length - 1) { idx++; renderStep(); App.beep(660, 0.05); } else finish(); });
  $('tutoSkip').addEventListener('click', finish);

  App.openTutorial = (then) => {
    done = then; idx = 0; renderStep(); show('scrTutorial');
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  };
})();
