/* SERPENTINA — gorros dibujados con canvas (estilo papel recortado: color plano y borde negro).
 * Hats.draw(ctx, id, x, y, u, t): (x, y) = punto de arriba de la cabeza, u = radio de la cabeza en px, t = tiempo (ms).
 * Hats.preview(canvas, id, headColor): cabeza de serpiente con el gorro, para la tienda y el perfil. */
(() => {
  'use strict';
  const INK = '#111';
  let C, X, Y, U;                 // contexto y origen actuales (en unidades de cabeza)
  const px = (v) => X + v * U, py = (v) => Y + v * U;

  function begin(ctx, x, y, u) { C = ctx; X = x; Y = y; U = u; C.lineJoin = 'round'; C.lineCap = 'round'; C.lineWidth = Math.max(1.4, u * 0.11); C.strokeStyle = INK; }
  function done(fill) { if (fill) { C.fillStyle = fill; C.fill(); } C.stroke(); }
  function poly(pts, fill) { C.beginPath(); pts.forEach(([a, b], i) => (i ? C.lineTo(px(a), py(b)) : C.moveTo(px(a), py(b)))); C.closePath(); done(fill); }
  function ell(cx, cy, rx, ry, fill, rot = 0, a0 = 0, a1 = Math.PI * 2, close = true) {
    C.beginPath(); C.ellipse(px(cx), py(cy), rx * U, ry * U, rot, a0, a1); if (close) C.closePath(); done(fill);
  }
  const circ = (cx, cy, r, fill) => ell(cx, cy, r, r, fill);
  function dome(cx, cy, rx, ry, fill) {        // media elipse hacia arriba, con la base recta
    C.beginPath(); C.ellipse(px(cx), py(cy), rx * U, ry * U, 0, Math.PI, Math.PI * 2); C.closePath(); done(fill);
  }
  function rect(x0, y0, x1, y1, fill, r = 0.08) {
    C.beginPath(); C.roundRect(px(x0), py(y0), (x1 - x0) * U, (y1 - y0) * U, r * U); done(fill);
  }
  function line(pts, w, color = INK) {
    C.save(); C.lineWidth = w * U; C.strokeStyle = color; C.beginPath();
    pts.forEach(([a, b], i) => (i ? C.lineTo(px(a), py(b)) : C.moveTo(px(a), py(b)))); C.stroke(); C.restore();
  }
  function star(cx, cy, r, fill) {
    const pts = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
    poly(pts, fill);
  }

  const D = {
    papel() {
      poly([[-1.15, 0.05], [1.15, 0.05], [0, -1.45]], '#f4f1e6');
      C.save(); C.clip(); for (const yy of [-0.95, -0.7, -0.45]) line([[-0.6, yy], [0.6, yy]], 0.05, '#9a9a9a'); C.restore();
      C.beginPath(); C.moveTo(px(-1.15), py(0.05)); C.lineTo(px(1.15), py(0.05)); C.lineTo(px(0), py(-1.45)); C.closePath(); C.stroke();
      rect(-1.2, -0.2, 1.2, 0.12, '#e3dccb', 0.04);
    },
    fiesta(t) {
      poly([[-0.62, 0.02], [0.62, 0.02], [0, -1.65]], '#ff5fa2');
      C.save(); C.beginPath(); C.moveTo(px(-0.62), py(0.02)); C.lineTo(px(0.62), py(0.02)); C.lineTo(px(0), py(-1.65)); C.closePath(); C.clip();
      for (let k = -3; k < 4; k++) line([[k * 0.35 - 0.6, 0.1], [k * 0.35 + 0.6, -1.7]], 0.14, '#ffd400'); C.restore();
      C.beginPath(); C.moveTo(px(-0.62), py(0.02)); C.lineTo(px(0.62), py(0.02)); C.lineTo(px(0), py(-1.65)); C.closePath(); C.stroke();
      circ(0, -1.7, 0.24, '#ffd400');
    },
    gorra() {
      ell(0.95, -0.05, 0.75, 0.2, '#1a3fb8');
      dome(0, 0, 0.95, 0.9, '#2d5bff');
      line([[0, -0.9], [0, -0.05]], 0.05, '#1a3fb8');
      circ(0, -0.92, 0.12, '#1a3fb8');
    },
    boina() {
      ell(0.05, -0.32, 1.05, 0.42, '#ff4b2b', -0.18);
      line([[-0.05, -0.74], [0.08, -0.95]], 0.1);
    },
    lana() {
      dome(0, -0.1, 0.95, 1.05, '#18c96b');
      for (const xx of [-0.5, -0.17, 0.17, 0.5]) line([[xx, -0.15], [xx * 0.8, -0.85]], 0.05, '#0b8f4a');
      rect(-1.02, -0.32, 1.02, 0.1, '#0b8f4a', 0.12);
      circ(0, -1.2, 0.3, '#ffffff');
    },
    flor() {
      for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 - Math.PI / 2; circ(0.4 + Math.cos(a) * 0.32, -0.5 + Math.sin(a) * 0.32, 0.26, '#ff8ad0'); }
      circ(0.4, -0.5, 0.2, '#ffd400');
      ell(-0.25, -0.15, 0.32, 0.14, '#18c96b', -0.5);
    },
    mono() {
      poly([[0, -0.45], [-0.95, -0.9], [-0.95, 0], ], '#ff4b2b');
      poly([[0, -0.45], [0.95, -0.9], [0.95, 0]], '#ff4b2b');
      for (const [a, b] of [[-0.62, -0.5], [0.62, -0.5], [-0.75, -0.25], [0.75, -0.25]]) { C.fillStyle = '#fff'; C.beginPath(); C.arc(px(a), py(b), 0.08 * U, 0, Math.PI * 2); C.fill(); }
      circ(0, -0.45, 0.2, '#c92a12');
    },
    chef() {
      circ(-0.45, -1.0, 0.45, '#ffffff'); circ(0.45, -1.0, 0.45, '#ffffff'); circ(0, -1.3, 0.52, '#ffffff');
      rect(-0.66, -0.75, 0.66, 0.02, '#ffffff', 0.05);
      line([[-0.3, -0.6], [-0.3, -0.15]], 0.05, '#bbb'); line([[0.3, -0.6], [0.3, -0.15]], 0.05, '#bbb');
    },
    vaquero() {
      C.beginPath(); C.moveTo(px(-1.45), py(-0.25)); C.quadraticCurveTo(px(0), py(0.35), px(1.45), py(-0.25));
      C.quadraticCurveTo(px(0), py(0.05), px(-1.45), py(-0.25)); C.closePath(); done('#a8683a');
      poly([[-0.72, -0.05], [-0.6, -1.0], [-0.2, -0.85], [0, -1.0], [0.2, -0.85], [0.6, -1.0], [0.72, -0.05]], '#c4824a');
      rect(-0.7, -0.38, 0.7, -0.14, '#5a3417', 0.03);
    },
    copa() {
      ell(0, 0, 1.15, 0.24, '#24243e');
      rect(-0.68, -1.55, 0.68, -0.02, '#2f2f4f', 0.06);
      rect(-0.68, -0.5, 0.68, -0.22, '#ff4b2b', 0.02);
    },
    paja() {
      ell(0, 0, 1.55, 0.36, '#f2c35b');
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; line([[Math.cos(a) * 0.9, Math.sin(a) * 0.2], [Math.cos(a) * 1.35, Math.sin(a) * 0.3]], 0.03, '#b9842b'); }
      dome(0, -0.05, 0.72, 0.68, '#f6d27a');
      rect(-0.72, -0.32, 0.72, -0.08, '#2d5bff', 0.03);
    },
    vueltiao() {
      ell(0, 0, 1.55, 0.34, '#f5ecd0');
      ell(0, 0, 1.25, 0.26, null); ell(0, 0, 0.95, 0.2, null);
      poly([[-0.62, -0.08], [-0.46, -0.98], [0.46, -0.98], [0.62, -0.08]], '#f5ecd0');
      C.save(); C.beginPath(); C.moveTo(px(-0.62), py(-0.08)); C.lineTo(px(-0.46), py(-0.98)); C.lineTo(px(0.46), py(-0.98)); C.lineTo(px(0.62), py(-0.08)); C.closePath(); C.clip();
      for (const yy of [-0.3, -0.55, -0.8]) {
        const pts = []; for (let k = 0; k <= 10; k++) pts.push([-0.7 + k * 0.14, yy + (k % 2 ? -0.08 : 0.08)]);
        line(pts, 0.07);
      }
      C.restore();
      C.beginPath(); C.moveTo(px(-0.62), py(-0.08)); C.lineTo(px(-0.46), py(-0.98)); C.lineTo(px(0.46), py(-0.98)); C.lineTo(px(0.62), py(-0.08)); C.closePath(); C.stroke();
    },
    minero(t) {
      ell(0, 0, 1.12, 0.2, '#e0a800');
      dome(0, -0.02, 0.92, 0.95, '#ffd400');
      line([[0, -0.95], [0, -0.1]], 0.05, '#c98d00');
      const glow = 0.5 + 0.5 * Math.sin((t || 0) / 300);
      C.save(); C.globalAlpha = 0.25 + glow * 0.25; C.fillStyle = '#fff6a6';
      C.beginPath(); C.moveTo(px(0), py(-0.55)); C.lineTo(px(-0.9), py(-1.6)); C.lineTo(px(0.9), py(-1.6)); C.closePath(); C.fill(); C.restore();
      circ(0, -0.55, 0.26, '#ffffff');
    },
    audifonos() {
      C.save(); C.lineWidth = 0.16 * U; C.strokeStyle = INK; C.beginPath(); C.ellipse(px(0), py(0.05), 1.0 * U, 1.0 * U, 0, Math.PI * 1.05, Math.PI * 1.95); C.stroke();
      C.lineWidth = 0.07 * U; C.strokeStyle = '#ff5fa2'; C.stroke(); C.restore();
      rect(-1.25, -0.25, -0.8, 0.45, '#ff5fa2', 0.18); rect(0.8, -0.25, 1.25, 0.45, '#ff5fa2', 0.18);
    },
    helice(t) {
      const cols = ['#ff4b2b', '#ffd400', '#18c96b', '#2d5bff'];
      for (let i = 0; i < 4; i++) {
        C.beginPath(); C.moveTo(px(0), py(0)); C.ellipse(px(0), py(0), 0.92 * U, 0.88 * U, 0, Math.PI + i * Math.PI / 4, Math.PI + (i + 1) * Math.PI / 4); C.closePath(); done(cols[i]);
      }
      line([[0, -0.88], [0, -1.2]], 0.08);
      const w = Math.abs(Math.cos((t || 0) / 90)) * 0.85 + 0.12;
      ell(-w / 2 - 0.02, -1.25, w / 2, 0.12, '#ff5fa2'); ell(w / 2 + 0.02, -1.25, w / 2, 0.12, '#38c6f4');
      circ(0, -1.25, 0.1, '#ffd400');
    },
    antenas(t) {
      const b = Math.sin((t || 0) / 220) * 0.08;
      line([[-0.3, 0], [-0.6, -1.15 + b]], 0.08); line([[0.3, 0], [0.6, -1.15 - b]], 0.08);
      circ(-0.6, -1.2 + b, 0.22, '#18c96b'); circ(0.6, -1.2 - b, 0.22, '#ff5fa2');
    },
    gato() {
      poly([[-0.95, 0.05], [-0.75, -1.0], [-0.2, -0.25]], '#24243e'); poly([[0.95, 0.05], [0.75, -1.0], [0.2, -0.25]], '#24243e');
      poly([[-0.78, -0.05], [-0.7, -0.7], [-0.38, -0.25]], '#ff8ad0'); poly([[0.78, -0.05], [0.7, -0.7], [0.38, -0.25]], '#ff8ad0');
    },
    navidad() {
      C.beginPath(); C.moveTo(px(-0.92), py(-0.1)); C.quadraticCurveTo(px(-0.4), py(-1.5), px(0.6), py(-1.35));
      C.quadraticCurveTo(px(1.05), py(-1.2), px(1.15), py(-0.8)); C.quadraticCurveTo(px(0.5), py(-0.9), px(0.92), py(-0.1)); C.closePath(); done('#e8202a');
      rect(-1.05, -0.35, 1.05, 0.12, '#ffffff', 0.18);
      circ(1.15, -0.72, 0.24, '#ffffff');
    },
    vikingo() {
      for (const s of [-1, 1]) {
        C.beginPath(); C.moveTo(px(s * 0.7), py(-0.35)); C.quadraticCurveTo(px(s * 1.55), py(-0.55), px(s * 1.45), py(-1.45));
        C.quadraticCurveTo(px(s * 1.2), py(-0.8), px(s * 0.75), py(-0.75)); C.closePath(); done('#f5ecd0');
      }
      dome(0, -0.02, 0.95, 0.9, '#9aa4b2');
      rect(-0.98, -0.3, 0.98, 0.05, '#c98d00', 0.04);
      line([[0, -0.9], [0, -0.3]], 0.1, '#6b7380');
    },
    pirata() {
      C.beginPath(); C.moveTo(px(-1.35), py(-0.05)); C.quadraticCurveTo(px(-0.9), py(-0.35), px(-0.85), py(-1.0));
      C.quadraticCurveTo(px(0), py(-0.55), px(0.85), py(-1.0)); C.quadraticCurveTo(px(0.9), py(-0.35), px(1.35), py(-0.05));
      C.quadraticCurveTo(px(0), py(0.25), px(-1.35), py(-0.05)); C.closePath(); done('#24243e');
      C.save(); C.lineWidth = 0.07 * U; C.strokeStyle = '#ffd400'; C.beginPath(); C.moveTo(px(-1.2), py(-0.05)); C.quadraticCurveTo(px(0), py(0.17), px(1.2), py(-0.05)); C.stroke(); C.restore();
      circ(0, -0.48, 0.2, '#ffffff');
      C.fillStyle = INK; for (const s of [-1, 1]) { C.beginPath(); C.arc(px(s * 0.07), py(-0.5), 0.05 * U, 0, Math.PI * 2); C.fill(); }
    },
    mago() {
      ell(0, 0, 1.25, 0.24, '#5b2bd6');
      C.beginPath(); C.moveTo(px(-0.78), py(-0.05)); C.quadraticCurveTo(px(-0.2), py(-1.2), px(0.35), py(-2.0));
      C.quadraticCurveTo(px(0.35), py(-1.0), px(0.78), py(-0.05)); C.closePath(); done('#8a4bff');
      star(-0.15, -0.62, 0.3, '#ffd400'); star(0.28, -1.12, 0.22, '#ffd400');
    },
    cuernos() {
      for (const s of [-1, 1]) {
        C.beginPath(); C.moveTo(px(s * 0.6), py(0.05)); C.quadraticCurveTo(px(s * 0.95), py(-0.5), px(s * 0.7), py(-1.0));
        C.quadraticCurveTo(px(s * 0.55), py(-0.45), px(s * 0.2), py(-0.15)); C.closePath(); done('#ff4b2b');
      }
    },
    aureola(t) {
      const b = Math.sin((t || 0) / 400) * 0.08;
      C.save(); C.shadowColor = '#ffe866'; C.shadowBlur = 0.5 * U;
      C.lineWidth = 0.26 * U; C.strokeStyle = INK; C.beginPath(); C.ellipse(px(0), py(-0.7 + b), 0.85 * U, 0.24 * U, 0, 0, Math.PI * 2); C.stroke();
      C.lineWidth = 0.13 * U; C.strokeStyle = '#ffd400'; C.stroke(); C.restore();
    },
    corona() {
      poly([[-0.95, 0.05], [-1.0, -0.95], [-0.5, -0.45], [0, -1.15], [0.5, -0.45], [1.0, -0.95], [0.95, 0.05]], '#e9b949');
      line([[-0.9, -0.25], [0.9, -0.25]], 0.05, '#b37f1c');
      circ(-0.5, -0.12, 0.13, '#ff4b2b'); circ(0, -0.12, 0.13, '#2d5bff'); circ(0.5, -0.12, 0.13, '#18c96b');
    },
    laurel() {
      for (const s of [-1, 1]) {
        for (let k = 0; k < 5; k++) {
          const a = Math.PI * (0.95 - k * 0.12), r = 0.95;
          const cx = s * Math.cos(a) * -r, cy = -0.1 - Math.sin(a) * 0.55 - k * 0.02;
          ell(cx, cy, 0.24, 0.12, k % 2 ? '#0b8f4a' : '#18c96b', s * (0.6 - k * 0.25));
        }
      }
      circ(0, -0.62, 0.12, '#ffd400');
    },
    estrellas(t) {
      const tw = (k) => 1 + Math.sin((t || 0) / 250 + k) * 0.08;
      star(-0.75, -0.55, 0.32 * tw(0), '#ffd400'); star(0.75, -0.55, 0.32 * tw(2), '#ffd400'); star(0, -0.95, 0.42 * tw(1), '#ffe866');
      rect(-0.95, -0.22, 0.95, 0.06, '#8a4bff', 0.1);
    },
    // ---------- Fase 4 ----------
    arepa() {
      ell(0, -0.5, 0.95, 0.42, '#f6d98a');
      for (const [a, b] of [[-0.45, -0.6], [0.1, -0.42], [0.45, -0.62], [-0.15, -0.72]]) ell(a, b, 0.12, 0.07, '#c98d00');
      ell(0.15, -0.9, 0.42, 0.14, '#fff6c0', -0.15);
    },
    pescador() {
      C.beginPath(); C.moveTo(px(-1.2), py(0.02)); C.lineTo(px(-0.75), py(-0.35)); C.lineTo(px(0.75), py(-0.35)); C.lineTo(px(1.2), py(0.02)); C.closePath(); done('#7fb069');
      dome(0, -0.3, 0.75, 0.7, '#9ccc65');
      line([[-0.75, -0.35], [0.75, -0.35]], 0.06, '#5a8a3a');
    },
    coronaflores() {
      C.save(); C.lineWidth = 0.14 * U; C.strokeStyle = '#18c96b'; C.beginPath(); C.ellipse(px(0), py(-0.15), 0.95 * U, 0.4 * U, 0, Math.PI * 1.05, Math.PI * 1.95); C.stroke(); C.restore();
      const F = [[-0.7, -0.35, '#ff5fa2'], [0, -0.62, '#ffd400'], [0.7, -0.35, '#38c6f4']];
      for (const [cx, cy, col] of F) {
        for (let k = 0; k < 5; k++) { const b = k * Math.PI * 0.4 - Math.PI / 2; circ(cx + Math.cos(b) * 0.2, cy + Math.sin(b) * 0.2, 0.17, col); }
        circ(cx, cy, 0.13, '#fff6a6');
      }
    },
    rana() {
      dome(0, 0, 1.0, 0.95, '#18c96b');
      for (const sx of [-0.5, 0.5]) { circ(sx, -0.85, 0.32, '#18c96b'); circ(sx, -0.88, 0.17, '#fff'); C.fillStyle = INK; C.beginPath(); C.arc(px(sx), py(-0.86), 0.08 * U, 0, 7); C.fill(); }
      C.save(); C.lineWidth = 0.07 * U; C.strokeStyle = INK; C.beginPath(); C.arc(px(0), py(-0.35), 0.35 * U, 0.2, Math.PI - 0.2); C.stroke(); C.restore();
    },
    cactus() {
      poly([[-0.5, 0.02], [0.5, 0.02], [0.4, -0.5], [-0.4, -0.5]], '#e07a4a');
      rect(-0.55, -0.62, 0.55, -0.42, '#c45f33', 0.05);
      rect(-0.2, -1.5, 0.2, -0.6, '#3aa655', 0.2);
      rect(0.18, -1.2, 0.48, -1.02, '#3aa655', 0.08); rect(0.32, -1.45, 0.5, -1.05, '#3aa655', 0.1);
      circ(0, -1.55, 0.12, '#ff5fa2');
    },
    safari() {
      ell(0, 0, 1.45, 0.3, '#d9c08a');
      dome(0, -0.05, 0.78, 0.8, '#e6d3a3');
      rect(-0.78, -0.35, 0.78, -0.12, '#8a6a3a', 0.03);
    },
    robin() {
      C.beginPath(); C.moveTo(px(-1.05), py(0.02)); C.quadraticCurveTo(px(-0.3), py(-1.2), px(1.15), py(-0.45)); C.lineTo(px(0.95), py(0.02)); C.closePath(); done('#2e8b57');
      C.beginPath(); C.moveTo(px(0.1), py(-0.55)); C.quadraticCurveTo(px(0.4), py(-1.6), px(-0.2), py(-1.75)); C.quadraticCurveTo(px(0.2), py(-1.1), px(0.1), py(-0.55)); C.closePath(); done('#ff4b2b');
      line([[0.05, -0.6], [-0.12, -1.6]], 0.04, '#7a1a0a');
    },
    marinero() {
      rect(-0.95, -0.95, 0.95, -0.15, '#ffffff', 0.25);
      rect(-0.95, -0.32, 0.95, 0.02, '#24243e', 0.05);
      ell(0.35, 0.05, 0.75, 0.16, '#24243e');
      star(0, -0.6, 0.22, '#ffd400');
    },
    bombero() {
      ell(0, 0.02, 1.25, 0.24, '#c92a12');
      dome(0, -0.02, 0.9, 1.0, '#ff4b2b');
      for (const xx of [-0.45, 0, 0.45]) line([[xx, -0.95], [xx * 1.2, -0.08]], 0.05, '#c92a12');
      poly([[-0.25, -0.35], [0.25, -0.35], [0.3, -0.85], [-0.3, -0.85]], '#ffd400');
    },
    pollito(t) {
      const b = Math.abs(Math.sin((t || 0) / 300)) * 0.06;
      circ(0, -0.6 - b, 0.55, '#ffe866');
      poly([[0.45, -0.65 - b], [0.8, -0.55 - b], [0.45, -0.45 - b]], '#ff8a00');
      C.fillStyle = INK; C.beginPath(); C.arc(px(0.2), py(-0.75 - b), 0.07 * U, 0, 7); C.fill();
      poly([[-0.15, -1.1 - b], [0, -1.35 - b], [0.12, -1.1 - b]], '#ffe866');
      ell(-0.3, -0.5 - b, 0.22, 0.13, '#ffd400', 0.4);
    },
    moto() {
      C.beginPath(); C.ellipse(px(0), py(-0.05), 1.05 * U, 1.15 * U, 0, Math.PI, Math.PI * 2); C.lineTo(px(1.05), py(0.1)); C.lineTo(px(-1.05), py(0.1)); C.closePath(); done('#2d5bff');
      C.beginPath(); C.ellipse(px(0.15), py(-0.35), 0.75 * U, 0.4 * U, 0, Math.PI * 1.05, Math.PI * 1.95); C.closePath(); done('#24243e');
      line([[-0.95, -0.55], [-0.3, -1.05]], 0.12, '#fff');
    },
    birrete() {
      rect(-0.6, -0.45, 0.6, 0.05, '#24243e', 0.05);
      poly([[-1.25, -0.55], [0, -0.95], [1.25, -0.55], [0, -0.2]], '#2f2f4f');
      line([[0, -0.6], [0.85, -0.5], [0.95, 0.05]], 0.06, '#ffd400');
      rect(0.85, 0.02, 1.05, 0.3, '#ffd400', 0.05);
    },
    nube(t) {
      const b = Math.sin((t || 0) / 450) * 0.08;
      circ(-0.45, -0.95 + b, 0.36, '#ffffff'); circ(0.4, -0.95 + b, 0.38, '#ffffff'); circ(0, -1.2 + b, 0.45, '#ffffff');
      C.fillStyle = '#ffffff'; C.fillRect(px(-0.45), py(-1.0 + b), 0.85 * U, 0.4 * U);
      line([[-0.75, -0.62 + b], [0.75, -0.62 + b]], 0.08);
      for (const xx of [-0.35, 0.05, 0.45]) line([[xx, -0.45 + b], [xx - 0.08, -0.25 + b]], 0.06, '#38c6f4');
    },
    tiara() {
      C.beginPath(); C.moveTo(px(-0.95), py(0.02)); C.quadraticCurveTo(px(0), py(-0.35), px(0.95), py(0.02)); C.lineTo(px(0.7), py(-0.45));
      C.lineTo(px(0.35), py(-0.35)); C.lineTo(px(0), py(-0.95)); C.lineTo(px(-0.35), py(-0.35)); C.lineTo(px(-0.7), py(-0.45)); C.closePath(); done('#d6dbe6');
      circ(0, -0.6, 0.14, '#ff5fa2'); circ(-0.5, -0.28, 0.08, '#38c6f4'); circ(0.5, -0.28, 0.08, '#38c6f4');
    },
    unicornio() {
      poly([[-0.3, -0.05], [0.3, -0.05], [0, -1.65]], '#fff1a8');
      for (const yy of [-0.45, -0.85, -1.2]) line([[-0.22 * (1 + yy / 1.65), yy + 0.12], [0.22 * (1 + yy / 1.65), yy - 0.05]], 0.05, '#e0a800');
      ell(-0.7, -0.15, 0.25, 0.12, '#ff8ad0', -0.5); ell(0.7, -0.15, 0.25, 0.12, '#c4a8ff', 0.5);
    },
    astronauta() {
      C.save(); C.globalAlpha = 0.35; C.fillStyle = '#9fe8ff'; C.beginPath(); C.arc(px(0), py(0.45), 1.45 * U, Math.PI * 1.02, Math.PI * 1.98); C.fill(); C.restore();
      C.beginPath(); C.arc(px(0), py(0.45), 1.45 * U, Math.PI * 1.02, Math.PI * 1.98); C.stroke();
      line([[-0.75, -0.55], [-0.35, -0.85]], 0.1, '#fff');
      rect(-0.35, -1.12, 0.35, -0.98, '#d6dbe6', 0.04);
      line([[0, -1.12], [0, -1.4]], 0.06); circ(0, -1.48, 0.1, '#ff4b2b');
    },
  };

  function draw(ctx, id, x, y, u, t) {
    const f = D[id];
    if (!f || !ctx.roundRect) return;
    ctx.save(); begin(ctx, x, y, u); f(t || 0); ctx.restore();
  }
  // Cabeza de serpiente mirando al frente + gorro
  function preview(canvas, id, headColor, t) {
    const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const r = Math.min(w, h) * 0.26, cx = w / 2, cy = h * 0.66;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.9)'; ctx.beginPath(); ctx.arc(cx + r * 0.16, cy + r * 0.16, r * 1.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = headColor || '#ffd400'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = Math.max(2, r * 0.12); ctx.strokeStyle = INK; ctx.stroke();
    for (const s of [-1, 1]) {
      const ex = cx + s * r * 0.42, ey = cy - r * 0.05;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, r * 0.36, 0, Math.PI * 2); ctx.fill(); ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ex + s * r * 0.08, ey + r * 0.06, r * 0.17, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    if (id) draw(ctx, id, cx, cy - r * 0.78, r, t);
  }

  window.Hats = { draw, preview, ids: Object.keys(D) };
})();
