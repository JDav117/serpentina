/* SERPENTINA — música generada en el momento con WebAudio (sin archivos de audio).
 * Bucle alegre en Do mayor: bajo, bombo, platillos y una melodía pentatónica que cambia cada 4 compases. */
(() => {
  'use strict';
  const BPM = 104, STEP = 60 / BPM / 4;            // semicorcheas
  const CHORDS = [[48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48]];   // C, G, Am, F (MIDI)
  const PENTA = [60, 62, 64, 67, 69, 72, 74, 76];
  let ac = null, master = null, noise = null, timer = null, step = 0, next = 0, playing = false, muted = false, stopAt = 0;

  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Melodías: 4 frases fijas (siempre suenan igual, así se vuelven reconocibles)
  const PHRASES = [1, 2, 3, 4].map((seed) => {
    const r = rng(seed * 7919); const notes = [];
    let idx = 3;
    for (let i = 0; i < 16; i++) {
      const on = i % 4 === 0 ? r() < 0.85 : i % 2 === 0 ? r() < 0.55 : r() < 0.2;
      idx = Math.max(0, Math.min(PENTA.length - 1, idx + Math.round((r() - 0.5) * 3)));
      notes.push(on ? PENTA[idx] : null);
    }
    return notes;
  });

  function ensure() {
    if (ac) return true;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
      const len = ac.sampleRate * 0.2; noise = ac.createBuffer(1, len, ac.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return true;
    } catch { return false; }
  }
  function tone(type, freq, t, dur, vol) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function kick(t) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(master); o.start(t); o.stop(t + 0.18);
  }
  function hat(t, vol) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = 'highpass'; f.frequency.value = 7000;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.06);
  }
  function schedule(i, t) {
    const bar = Math.floor(i / 16) % 16, s = i % 16, chord = CHORDS[bar % 4];
    if (s === 0 || s === 8) kick(t);
    if (s % 2 === 0) hat(t, s % 4 === 0 ? 0.05 : 0.025);
    if (s === 0 || s === 6 || s === 8 || s === 14) tone('triangle', hz(chord[0] - 12 + (s === 14 ? 7 : 0)), t, STEP * 1.8, 0.22);
    if (s % 4 === 2) tone('sine', hz(chord[1 + (s >> 3) % 2] + 12), t, STEP * 1.2, 0.05);         // acordes suaves
    const phrase = PHRASES[(Math.floor(bar / 4) + (bar % 4 === 3 ? 1 : 0)) % PHRASES.length];
    const n = phrase[s];
    if (n && bar % 8 !== 7) tone('square', hz(n), t, STEP * 0.9, 0.035);
  }
  function loop() {
    while (next < ac.currentTime + 0.12) {
      schedule(step, next);
      step++; next += STEP;
    }
    if (stopAt && ac.currentTime > stopAt) stop();
  }
  function start(previewSec) {
    if (muted || !ensure()) return;
    if (ac.state === 'suspended') ac.resume();
    stopAt = previewSec ? ac.currentTime + previewSec : 0;
    if (playing) return;
    playing = true; next = ac.currentTime + 0.05;
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setValueAtTime(master.gain.value, ac.currentTime);
    master.gain.linearRampToValueAtTime(0.14, ac.currentTime + 0.6);
    timer = setInterval(loop, 25);
  }
  function stop() {
    if (!playing || !ac) return;
    playing = false; stopAt = 0;
    clearInterval(timer);
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setValueAtTime(master.gain.value, ac.currentTime);
    master.gain.linearRampToValueAtTime(0, ac.currentTime + 0.3);
  }
  window.SerpMusic = {
    start: () => start(0),
    preview: () => start(4),
    stop,
    setMuted(m) { muted = m; if (m) stop(); },
  };
})();
