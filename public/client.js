/* SERPENTINA — la culebrita de papel (cliente) */
(() => {
  'use strict';
  const Core = window.SnakeCore;
  const Meta = window.SerpMeta;
  const { W, H } = Core.CONFIG;
  const N = W * H;
  const $ = (id) => document.getElementById(id);
  const App = window.SerpApp = window.SerpApp || {};    // funciones compartidas con social.js y clan.js
  // Ícono del set propio (public/index.html → <symbol id="i-...">)
  function icon(id) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'ic'); svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(NS, 'use'); use.setAttribute('href', '#i-' + id); svg.append(use);
    return svg;
  }
  const MODE_ICON = { comp: 'trophy', libre: 'balloon', daily: 'calendar', duel: 'swords', tiempo: 'stopwatch' };
  function setModeLabel(el, m, text) { el.textContent = ''; el.append(icon(MODE_ICON[m] || 'trophy'), ' ' + text); }
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const PAUSE_MS = Core.CONFIG.PAUSE_MAX_MS;          // competitivo y reto
  const LIBRE_PAUSE_MS = 60 * 60 * 1000;              // libre: hasta 1 hora
  const MODE_INFO = {
    comp:  { chip: '', tag: 'Competitivo', name: 'competitivo' },
    libre: { chip: 'Libre', tag: 'Libre', name: 'libre' },
    daily: { chip: 'Reto', tag: 'Reto del día', name: 'del reto de hoy' },
    duel:  { chip: 'Reto', tag: 'Reto a un amigo', name: 'del reto' },
    tiempo: { chip: 'Contrarreloj', tag: 'Contrarreloj', name: 'de contrarreloj' },
  };
  let duelInfo = null;
  let myHat = null;
  try { myHat = localStorage.getItem('serpentina_hat') || null; } catch {}
  function setHat(id) { myHat = id || null; try { id ? localStorage.setItem('serpentina_hat', id) : localStorage.removeItem('serpentina_hat'); } catch {} }            // { id, opponent } mientras juegas un reto de amigo

  // ---------- Región del jugador (sin GPS: zona horaria / idioma) ----------
  const TZ_CC = {
    'America/Bogota': 'CO', 'America/Lima': 'PE', 'America/Caracas': 'VE', 'America/Guayaquil': 'EC',
    'America/La_Paz': 'BO', 'America/Santiago': 'CL', 'America/Argentina/Buenos_Aires': 'AR',
    'America/Montevideo': 'UY', 'America/Asuncion': 'PY', 'America/Sao_Paulo': 'BR', 'America/Bahia': 'BR',
    'America/Mexico_City': 'MX', 'America/Monterrey': 'MX', 'America/Tijuana': 'MX',
    'America/Guatemala': 'GT', 'America/Panama': 'PA', 'America/Costa_Rica': 'CR', 'America/Managua': 'NI',
    'America/El_Salvador': 'SV', 'America/Tegucigalpa': 'HN', 'America/Santo_Domingo': 'DO',
    'America/Havana': 'CU', 'America/Puerto_Rico': 'PR',
    'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US',
    'America/Phoenix': 'US', 'America/Toronto': 'CA', 'America/Vancouver': 'CA',
    'Europe/Madrid': 'ES', 'Europe/Lisbon': 'PT', 'Europe/London': 'GB', 'Europe/Paris': 'FR',
    'Europe/Berlin': 'DE', 'Europe/Rome': 'IT', 'Europe/Amsterdam': 'NL', 'Europe/Moscow': 'RU',
    'Africa/Casablanca': 'MA', 'Africa/Lagos': 'NG', 'Africa/Johannesburg': 'ZA',
    'Asia/Tokyo': 'JP', 'Asia/Shanghai': 'CN', 'Asia/Kolkata': 'IN', 'Asia/Manila': 'PH',
    'Australia/Sydney': 'AU',
  };
  const CC_NAME = {
    CO: 'Colombia', PE: 'Perú', VE: 'Venezuela', EC: 'Ecuador', BO: 'Bolivia', CL: 'Chile',
    AR: 'Argentina', UY: 'Uruguay', PY: 'Paraguay', BR: 'Brasil', MX: 'México', GT: 'Guatemala',
    PA: 'Panamá', CR: 'Costa Rica', NI: 'Nicaragua', SV: 'El Salvador', HN: 'Honduras',
    DO: 'R. Dominicana', CU: 'Cuba', PR: 'Puerto Rico', US: 'Estados Unidos', CA: 'Canadá',
    ES: 'España', PT: 'Portugal', GB: 'Reino Unido', FR: 'Francia', DE: 'Alemania', IT: 'Italia',
    NL: 'Países Bajos', RU: 'Rusia', MA: 'Marruecos', NG: 'Nigeria', ZA: 'Sudáfrica',
    JP: 'Japón', CN: 'China', IN: 'India', PH: 'Filipinas', AU: 'Australia',
  };
  // 1) la zona horaria (más confiable: el idioma del navegador suele decir "España"
  //    aunque estés en Colombia), 2) el idioma, 3) "Mundo".
  const DETECTED = (() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      if (TZ_CC[tz]) return TZ_CC[tz];
    } catch {}
    try {
      const loc = (navigator.languages && navigator.languages[0]) || navigator.language || '';
      const m = loc.match(/[-_]([A-Za-z]{2})$/);
      if (m && CC_NAME[m[1].toUpperCase()]) return m[1].toUpperCase();
    } catch {}
    return 'XX';
  })();
  // País del jugador: se detecta solo y queda fijo al registrarse (lo guarda el servidor)
  let REGION = DETECTED;
  const LOCALE = window.SerpI18n ? SerpI18n.locale : 'es-CO';
  const T = (txt) => (window.SerpI18n ? SerpI18n.t(txt) : txt);
  let regionNames = null;
  try { if (LOCALE !== 'es-CO') regionNames = new Intl.DisplayNames([LOCALE], { type: 'region' }); } catch {}
  const countryName = (cc) => (cc === 'XX' ? T('el mundo') : (regionNames && /^[A-Z]{2}$/.test(cc) ? regionNames.of(cc) : CC_NAME[cc]) || cc);
  // Bandera emoji a partir del código (CO → 🇨🇴). La fuente "Banderas" la dibuja también en Windows.
  const flag = (cc) => (/^[A-Z]{2}$/.test(cc || '') && cc !== 'XX'
    ? String.fromCodePoint(...[...cc].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65)) : '🌍');
  const regionLabel = (cc) => (cc === 'XX' ? '🌍 Mundo' : flag(cc) + ' ' + countryName(cc));
  const fmtN = (n) => Number(n || 0).toLocaleString(LOCALE);

  // ---------- Jugador guardado ----------
  const STORE = 'culebrita_player_v1';
  let me = null;
  try { me = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch { me = null; }
  const saveMe = () => { try { localStorage.setItem(STORE, JSON.stringify(me)); } catch {} };
  if (me && me.regionLocked && me.region) REGION = me.region;
  let muted = false;
  try { muted = localStorage.getItem('serpentina_mute') === '1'; } catch {}
  // Ajustes: música, vibración, flechas en pantalla, idioma
  const touchDevice = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const settings = { music: true, vib: true, dpad: touchDevice, lang: window.SerpI18n ? SerpI18n.lang : 'es' };
  try { Object.assign(settings, JSON.parse(localStorage.getItem('serpentina_settings') || '{}')); } catch {}
  const saveSettings = () => { try { localStorage.setItem('serpentina_settings', JSON.stringify(settings)); } catch {} };
  function vib(pattern) { if (settings.vib && navigator.vibrate) { try { navigator.vibrate(pattern); } catch {} } }

  async function api(path, body) {
    const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {};
    const r = await fetch(path, opt);
    let data = {};
    try { data = await r.json(); } catch {}
    if (!r.ok) { const e = new Error(data.error || 'No hay conexión con el servidor'); e.status = r.status; throw e; }
    return data;
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- Pantallas ----------
  const SCREENS = ['scrRegister', 'scrRecover', 'scrCode', 'scrHome', 'scrPause', 'scrOver', 'scrAch', 'scrSkins',
    'scrRanking', 'scrAccount', 'scrSettings'];
  const extraScreens = (ids) => { for (const id of ids) if (!SCREENS.includes(id)) SCREENS.push(id); };
  let screen = null;
  function show(id) {
    screen = id;
    for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id);
    $('brand').classList.toggle('hidden', !['scrRegister', 'scrRecover', 'scrCode', 'scrHome'].includes(id));
    const ov = $('overlay');
    ov.classList.remove('hidden');
    ov.scrollTop = 0;
    ov.classList.toggle('cover', id === 'scrPause');
    ov.classList.toggle('over', id === 'scrOver');
    $('hud').classList.add('hidden');
  }
  function hideOverlay() {
    screen = null;
    $('overlay').classList.add('hidden');
    $('hud').classList.remove('hidden');
  }
  let toastTimer = null;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 2400);
  }

  // ---------- Pantalla de Ranking ----------
  let rkMode = 'comp', rkReq = 0;
  function fillList(ol, rows, emptyText, showCC) {
    ol.textContent = '';
    if (!rows.length) {
      const li = document.createElement('li'); li.className = 'empty'; li.textContent = emptyText; ol.append(li); return;
    }
    rows.forEach((row, i) => {
      const li = document.createElement('li');
      if (me && row.name === me.name) li.classList.add('me');
      const rk = document.createElement('span'); rk.className = 'rank'; rk.textContent = i + 1;
      const nm = document.createElement('span'); nm.className = 'nm';
      if (showCC && row.region && row.region !== 'XX') {
        const cc = document.createElement('span'); cc.className = 'cc'; cc.textContent = flag(row.region);
        cc.title = countryName(row.region); cc.setAttribute('aria-label', countryName(row.region)); nm.append(cc);
      }
      const who = document.createElement('button'); who.type = 'button'; who.className = 'who';
      who.textContent = row.name; who.title = 'Ver perfil de ' + row.name;
      who.addEventListener('click', () => App.openProfile && App.openProfile(row.name, () => openRanking()));
      nm.append(who);
      const sc = document.createElement('b'); sc.className = 'sc'; sc.textContent = fmtN(row.score);
      li.append(rk, nm, sc);
      if (row.replay) {
        const pl = document.createElement('button'); pl.type = 'button'; pl.className = 'rk-play';
        pl.title = 'Ver la repetición de ' + row.name; pl.setAttribute('aria-label', pl.title); pl.textContent = '▶';
        pl.addEventListener('click', () => watchReplay(row.name, rkMode, () => openRanking()));
        li.append(pl);
      }
      ol.append(li);
    });
  }
  function meLine(el, info, isCountry) {
    el.textContent = '';
    if (!me) return;
    if (isCountry && REGION === 'XX') { el.textContent = 'No detectamos tu país: cuentas solo en el mundo.'; return; }
    if (!info.rank) {
      el.textContent = rkMode === 'daily' ? 'Aún no tienes puntaje en el reto de hoy.'
        : rkMode === 'week' ? 'Aún no juegas competitivo esta semana.' : 'Aún no tienes puntaje en este modo.';
      return;
    }
    el.append('Tú: puesto ');
    const b = document.createElement('b'); b.textContent = fmtN(info.rank); el.append(b);
    el.append(` de ${fmtN(info.total)} (${fmtN(info.myScore)} pts)`);
  }
  async function openRanking(m) {
    rkMode = m || rkMode;
    for (const t of document.querySelectorAll('.rk-tab[data-mode]')) {
      const on = t.dataset.mode === rkMode;
      t.classList.toggle('active', on); t.setAttribute('aria-selected', String(on));
    }
    $('rkCountryTitle').textContent = REGION === 'XX' ? '📍 Mi país' : regionLabel(REGION);
    for (const id of ['rkWorld', 'rkCountry']) fillList($(id), [], 'Cargando…');
    $('rkWorldMe').textContent = ''; $('rkCountryMe').textContent = '';
    $('rkNote').textContent = '';
    show('scrRanking');
    const req = ++rkReq;
    try {
      const d = await api(`/api/ranking?mode=${rkMode}&region=${encodeURIComponent(REGION)}&me=${encodeURIComponent(me ? me.name : '')}`);
      if (req !== rkReq) return;                       // el jugador ya cambió de pestaña
      const empty = rkMode === 'daily' ? 'Nadie ha jugado el reto de hoy. El primer puesto es tuyo.'
        : rkMode === 'week' ? 'Nadie ha jugado competitivo esta semana. El primer puesto es tuyo.'
        : 'Nadie ha jugado este modo todavía. El primer puesto es tuyo.';
      if (rkMode === 'week') $('rkNote').textContent = `Cuenta tu mejor partida competitiva de la semana. Se reinicia el lunes (en ${untilText(d.nextInMs)}).`;
      if (rkMode === 'daily') $('rkNote').textContent = 'El reto cambia cada día a medianoche (hora de Colombia).';
      fillList($('rkWorld'), d.world.top, empty, true);
      fillList($('rkCountry'), d.country.top, REGION === 'XX' ? 'Sin país detectado.' : `Nadie de ${countryName(REGION)} todavía. ¡Sé el primero!`, false);
      meLine($('rkWorldMe'), d.world, false);
      meLine($('rkCountryMe'), d.country, true);
    } catch {
      if (req !== rkReq) return;
      for (const id of ['rkWorld', 'rkCountry']) fillList($(id), [], 'Sin conexión con el servidor.');
    }
  }
  for (const t of document.querySelectorAll('.rk-tab[data-mode]')) t.addEventListener('click', () => openRanking(t.dataset.mode));
  $('btnRanking').addEventListener('click', () => openRanking('comp'));
  $('btnOverRanking').addEventListener('click', () => openRanking(lastMode));
  function updateRegionUI() { $('homeRegion').textContent = regionLabel(REGION); }
  updateRegionUI();

  // ---------- Perfil y reto del día ----------
  let profile = null;
  let mode = 'comp', lastMode = 'comp';
  const bestMax = (prof) => (prof && prof.best ? Math.max(prof.best.comp || 0, prof.best.libre || 0, prof.best.tiempo || 0) : 0);
  function updateHomeBests() {
    $('homeBestComp').textContent = fmtN(profile ? profile.best.comp : 0);
    $('homeBestLibre').textContent = fmtN(profile ? profile.best.libre : 0);
    $('homeBestTiempo').textContent = fmtN(profile ? profile.best.tiempo || 0 : 0);
  }
  async function loadProfile() {
    if (!me) return;
    try {
      profile = await api('/api/profile', { playerId: me.playerId, key: me.key, region: DETECTED });
      if (profile.region && profile.region !== REGION) {          // el país fijo lo decide el servidor
        REGION = profile.region; me.region = REGION; me.regionLocked = true; saveMe();
        updateRegionUI();
      } else if (!me.regionLocked) { me.regionLocked = true; saveMe(); }
      updateHomeBests();
      updateDailyButton();
      updateAchCount();
      updateBadges();
      updateProgressUI();
      const srv = profile.skin && Meta.SKINS.find((k) => k.id === profile.skin);
      if (srv && srv.id !== skin.id && isUnlocked(srv, profile)) { skin = srv; try { localStorage.setItem('serpentina_skin', skin.id); } catch {} }
      if (!isUnlocked(skin, profile)) { skin = Meta.SKINS[0]; try { localStorage.setItem('serpentina_skin', skin.id); } catch {} }
    } catch (err) {
      if (err.status === 401) { forgetMe(); goHome(); toast('Tu sesión en este equipo se cerró. Entra con tu código.'); }
    }
  }
  function updateProgressUI() {
    const pg = profile && profile.progress;
    if (!pg) return;
    if (pg.hat !== myHat) setHat(pg.hat);
    $('lvlNum').textContent = pg.level;
    $('lvlFill').style.width = pg.need ? Math.round(pg.into / pg.need * 100) + '%' : '100%';
    $('homeScraps').textContent = fmtN(pg.scraps);
    $('misCount').textContent = `${pg.missions.done}/${pg.missions.total}`;
    $('btnMissions').classList.toggle('mis-all', pg.missions.done === pg.missions.total);
    $('misSeason').textContent = `🏅 ${fmtN(pg.season.points)} pts`;
  }
  function setBadge(id, n) {
    const b = $(id); if (!b) return;
    b.textContent = n > 9 ? '9+' : String(n); b.classList.toggle('hidden', !(n > 0));
  }
  function updateBadges() {
    const bd = (profile && profile.badges) || {};
    setBadge('badgeFriends', (bd.friends || 0) + (bd.duels || 0));
    setBadge('badgeClan', bd.clanRequests || 0);
    const cl = profile && profile.clan;
    $('clanBtnText').textContent = cl ? cl.name : 'Clan';
  }
  function forgetMe() { try { localStorage.removeItem(STORE); } catch {} me = null; profile = null; }
  function untilText(ms) {
    const m = Math.max(1, Math.round(ms / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24);
    if (d > 0) return `${d} d ${h % 24} h`;
    return h > 0 ? `${h} h ${m % 60} min` : `${m} min`;
  }
  function updateDailyButton() {
    const b = $('btnDaily'), sub = $('dailySub');
    if (!profile) { sub.textContent = 'El mismo mapa para todos, 3 intentos al día'; b.disabled = false; return; }
    const d = profile.daily;
    if (d.triesLeft > 0) {
      sub.textContent = `Mismo mapa para todos. Te quedan ${d.triesLeft} intento${d.triesLeft === 1 ? '' : 's'}.`;
      b.disabled = false;
    } else {
      sub.textContent = `Ya jugaste el de hoy. Nuevo reto en ${untilText(d.nextInMs)}.`;
      b.disabled = true;
    }
  }

  // ---------- Logros ----------
  function updateAchCount() {
    const got = profile ? Object.keys(profile.achievements || {}).length : 0;
    $('achCount').textContent = `${got}/${Meta.ACHIEVEMENTS.length}`;
  }
  function openAchievements() {
    const have = (profile && profile.achievements) || {};
    const got = Object.keys(have).length;
    $('achSummary').textContent = got === 0 ? 'Todavía no tienes logros. Juega una partida para ganar el primero.'
      : `Llevas ${got} de ${Meta.ACHIEVEMENTS.length}.`;
    const ul = $('achGrid'); ul.textContent = '';
    for (const a of Meta.ACHIEVEMENTS) {
      const li = document.createElement('li'); li.className = 'ach ' + (have[a.id] ? 'got' : 'locked');
      const ic = document.createElement('span'); ic.className = 'ach-icon'; ic.textContent = a.icon;
      const nm = document.createElement('b'); nm.textContent = a.name;
      const d = document.createElement('span'); d.className = 'd';
      d.textContent = have[a.id] ? a.desc + ' Ganado el ' + new Date(have[a.id]).toLocaleDateString(LOCALE) + '.' : a.desc;
      li.append(ic, nm, d); ul.append(li);
    }
    show('scrAch');
  }
  function showNewSkins(list) {
    if (!list.length) return;
    const box = $('overAch');
    const p = document.createElement('p'); p.textContent = list.length === 1 ? '¡Color nuevo desbloqueado!' : '¡Colores nuevos desbloqueados!';
    box.append(p);
    for (const k of list) {
      const st = document.createElement('span'); st.className = 'sticker sticker-skin';
      st.append(beadPreview(k)); st.append(document.createTextNode(k.name)); box.append(st);
    }
    box.classList.remove('hidden');
  }
  function showNewAchievements(ids) {
    const box = $('overAch'); box.textContent = '';
    if (!ids.length) { box.classList.add('hidden'); return; }
    if (profile) { for (const id of ids) profile.achievements[id] = Date.now(); updateAchCount(); }
    const p = document.createElement('p'); p.textContent = ids.length === 1 ? '¡Logro nuevo!' : `¡${ids.length} logros nuevos!`;
    box.append(p);
    ids.forEach((id, i) => {
      const a = Meta.ACHIEVEMENTS.find((x) => x.id === id); if (!a) return;
      const st = document.createElement('span'); st.className = 'sticker';
      st.style.animationDelay = (0.15 * i) + 's';
      st.textContent = `${a.icon} ${a.name}`; box.append(st);
    });
    box.classList.remove('hidden');
    beep(1320, 0.12, 0.05, 'triangle');
  }
  $('btnAch').addEventListener('click', openAchievements);

  // ---------- Colores de serpiente ----------
  const ownedSkins = (prof) => Object.fromEntries(((prof && prof.progress && prof.progress.skins) || []).map((id) => [id, 1]));
  const isUnlocked = (k, prof) => Meta.skinUnlocked(k, bestMax(prof), prof && prof.achievements, ownedSkins(prof));
  function unlockText(k) {
    if (k.unlock.price) {
      const lvl = profile && profile.progress ? profile.progress.level : 1;
      return lvl < (k.unlock.level || 0) ? `🔒 Nivel ${k.unlock.level} · ✂️ ${fmtN(k.unlock.price)}` : `✂️ ${fmtN(k.unlock.price)}`;
    }
    if (k.unlock.ach) {
      const a = Meta.ACHIEVEMENTS.find((x) => x.id === k.unlock.ach);
      return `🔒 Gana el logro ${a ? a.name : k.unlock.ach}`;
    }
    return `🔒 Llega a ${fmtN(k.unlock.best)} puntos`;
  }
  function beadPreview(k) {
    const row = document.createElement('div'); row.className = 'beads';
    for (let i = 0; i < 7; i++) {
      const b = document.createElement('span'); b.className = 'bead';
      b.style.background = k.colors[i % k.colors.length]; row.append(b);
    }
    const h = document.createElement('span'); h.className = 'bead bead-head'; h.style.background = k.head;
    h.append(document.createElement('i'), document.createElement('i'));
    row.append(h);
    return row;
  }
  function openSkins() {
    const ul = $('skinGrid'); ul.textContent = '';
    for (const k of Meta.SKINS) {
      const ok = isUnlocked(k, profile);
      const li = document.createElement('li'); li.className = 'skin' + (ok ? '' : ' locked') + (k.id === skin.id ? ' current' : '');
      li.append(beadPreview(k));
      const nm = document.createElement('b'); nm.textContent = k.name; li.append(nm);
      if (k.id === skin.id) {
        const t = document.createElement('span'); t.className = 'skin-state'; t.textContent = '✓ En uso'; li.append(t);
      } else if (ok) {
        const btn = document.createElement('button'); btn.className = 'btn btn-yellow btn-small'; btn.textContent = 'Usar';
        btn.addEventListener('click', () => {
          skin = k; try { localStorage.setItem('serpentina_skin', k.id); } catch {}
          beep(880, 0.08); openSkins();
          if (me) api('/api/shop/equip-skin', { playerId: me.playerId, key: me.key, id: k.id }).catch(() => {});
        });
        li.append(btn);
      } else if (k.unlock.price && (!profile || !profile.progress || profile.progress.level >= (k.unlock.level || 0))) {
        const have = profile && profile.progress ? profile.progress.scraps : 0;
        const btn = document.createElement('button');
        btn.className = 'btn btn-small ' + (have >= k.unlock.price ? 'btn-green' : 'btn-white');
        btn.textContent = `✂️ ${fmtN(k.unlock.price)}`;
        btn.addEventListener('click', async () => {
          if (have < k.unlock.price) { toast(`Te faltan ${fmtN(k.unlock.price - have)} recortes.`); return; }
          btn.disabled = true;
          try {
            await api('/api/shop/buy-skin', { playerId: me.playerId, key: me.key, id: k.id });
            skin = k; try { localStorage.setItem('serpentina_skin', k.id); } catch {}
            toast(`¡Compraste el color ${k.name}!`); beep(988, 0.1, 0.05, 'triangle');
            await loadProfile(); openSkins();
          } catch (err) { toast(err.message); btn.disabled = false; }
        });
        li.append(btn);
      } else {
        const t = document.createElement('span'); t.className = 'skin-state'; t.textContent = unlockText(k); li.append(t);
      }
      ul.append(li);
    }
    show('scrSkins');
  }
  $('btnSkins').addEventListener('click', openSkins);
  function unlockedSkinIds(prof) { return new Set(Meta.SKINS.filter((k) => isUnlocked(k, prof)).map((k) => k.id)); }
  for (const b of document.querySelectorAll('.btn-back')) b.addEventListener('click', goHome);

  // ---------- Inicio / registro ----------
  function goHome() {
    game = null; dead = false; particles = []; popups = []; confetti = [];
    if (!me) {
      show('scrRegister');
      $('regRegion').textContent = 'Vas a jugar por ' + regionLabel(REGION) + ' (se detecta solo).';
      setTimeout(() => $('regName').focus(), 50);
    } else {
      $('homeName').textContent = me.name;
      updateRegionUI(); updateHomeBests();
      show('scrHome');
      loadProfile();
    }
  }

  // Código secreto: se muestra al registrarse o al crear uno nuevo
  let afterCode = null;
  function showCode(code, then) {
    $('codeBox').textContent = code; afterCode = then; show('scrCode');
  }
  $('btnCopyCode').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('codeBox').textContent); toast('Código copiado'); }
    catch { toast('No se pudo copiar: anótalo a mano'); }
  });
  $('btnCodeDone').addEventListener('click', () => { const f = afterCode || goHome; afterCode = null; f(); });

  // Entrar con nombre + código desde otro equipo
  $('btnGoRecover').addEventListener('click', () => { $('recMsg').textContent = ''; show('scrRecover'); setTimeout(() => $('recName').focus(), 50); });
  $('btnRecBack').addEventListener('click', goHome);
  $('recCode').addEventListener('input', () => {
    const raw = $('recCode').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    $('recCode').value = raw.length > 4 ? raw.slice(0, 4) + '-' + raw.slice(4) : raw;
  });
  $('recForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('recBtn'); btn.disabled = true; $('recMsg').textContent = '';
    try {
      const r = await api('/api/recover', { name: $('recName').value, code: $('recCode').value });
      me = { playerId: r.playerId, key: r.key, name: r.name, region: r.region, regionLocked: true };
      REGION = r.region; saveMe();
      $('recName').value = ''; $('recCode').value = '';
      goHome(); toast(`¡Hola de nuevo, ${r.name}!`);
    } catch (err) { $('recMsg').textContent = err.message; }
    btn.disabled = false;
  });

  // Mi cuenta
  let logoutArmed = null;
  async function openAccount() {
    if (!me) return goHome();
    if (!profile) await loadProfile();
    if (!profile) return;
    $('accName').textContent = profile.name;
    $('accRegion').textContent = regionLabel(profile.region);
    $('accComp').textContent = fmtN(profile.best.comp);
    $('accLibre').textContent = fmtN(profile.best.libre);
    $('accTiempo').textContent = fmtN(profile.best.tiempo || 0);
    $('accGames').textContent = fmtN(profile.games);
    $('accCodeInfo').textContent = profile.hasRecovery
      ? 'Ya tienes un código. Si lo perdiste, crea uno nuevo: el anterior dejará de servir.'
      : 'Aún no tienes código. Créalo para poder entrar desde otro celular o PC.';
    $('btnNewCode').textContent = profile.hasRecovery ? 'Crear código nuevo' : 'Crear código';
    resetLogout();
    show('scrAccount');
  }
  function resetLogout() { clearTimeout(logoutArmed); logoutArmed = null; $('btnLogout').textContent = 'Cerrar sesión aquí'; }
  $('btnAccount').addEventListener('click', openAccount);
  $('btnNewCode').addEventListener('click', async () => {
    try {
      const r = await api('/api/recovery/new', { playerId: me.playerId, key: me.key });
      profile.hasRecovery = true;
      showCode(r.recovery, openAccount);
    } catch (err) { toast(err.message); }
  });
  $('delForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('delMsg').textContent = '';
    try {
      await api('/api/account/delete', { playerId: me.playerId, key: me.key, confirm: $('delName').value });
      forgetMe(); goHome(); toast('Tu cuenta y tus datos se borraron.');
    } catch (err) { $('delMsg').textContent = err.message; }
  });
  $('btnLogout').addEventListener('click', async () => {
    if (!logoutArmed) {                                  // primer toque: pedir confirmación
      $('btnLogout').textContent = profile && profile.hasRecovery ? '¿Seguro? Toca otra vez' : 'Sin código no podrás volver. ¿Seguro?';
      logoutArmed = setTimeout(resetLogout, 4000);
      return;
    }
    resetLogout();
    try { await api('/api/logout', { playerId: me.playerId, key: me.key }); } catch {}
    forgetMe(); goHome(); toast('Sesión cerrada en este equipo');
  });

  let checkTimer = null;
  $('regName').addEventListener('input', () => {
    clearTimeout(checkTimer); $('regMsg').textContent = '';
    const v = $('regName').value.trim();
    if (v.length < 3) return;
    checkTimer = setTimeout(async () => {
      try {
        const r = await api('/api/check-name', { name: v });
        if (r.reason === 'formato') $('regMsg').textContent = 'Usa de 3 a 16 letras, números, espacios, _ o -';
        else if (!r.ok) $('regMsg').textContent = '✗ Ese nombre ya lo tiene otro jugador';
        else $('regMsg').textContent = '✓ Nombre libre';
      } catch {}
    }, 350);
  });
  $('regForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('regBtn'); btn.disabled = true;
    try {
      const r = await api('/api/register', { name: $('regName').value, region: REGION });
      me = { playerId: r.playerId, key: r.key, name: r.name, region: r.region, regionLocked: true };
      REGION = r.region; saveMe();
      showCode(r.recovery, goHome);
    } catch (err) { $('regMsg').textContent = err.message; }
    btn.disabled = false;
  });

  // ---------- Sonido ----------
  let audio = null;
  function beep(freq, dur = 0.07, vol = 0.05, type = 'square') {
    if (muted) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = freq; o.type = type; g.gain.value = vol;
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
      o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
    } catch {}
  }
  function updateMute() {
    for (const id of ['btnMuteHud', 'btnMuteHome']) {
      $(id).textContent = ''; $(id).append(icon(muted ? 'mute' : 'sound'));
      $(id).setAttribute('aria-pressed', String(muted));
    }
    if (window.SerpMusic) SerpMusic.setMuted(muted);
  }
  for (const id of ['btnMuteHud', 'btnMuteHome']) {
    $(id).addEventListener('click', () => {
      muted = !muted; try { localStorage.setItem('serpentina_mute', muted ? '1' : '0'); } catch {}
      updateMute(); $(id).blur();
    });
  }
  updateMute();

  // ---------- Ajustes ----------
  function paintSettings() {
    const sw = (id, on) => { $(id).classList.toggle('on', on); $(id).setAttribute('aria-checked', String(on)); };
    sw('setSound', !muted); sw('setMusic', settings.music); sw('setVib', settings.vib); sw('setDpad', settings.dpad);
    for (const b of document.querySelectorAll('[data-lang]')) b.classList.toggle('active', b.dataset.lang === settings.lang);
    $('setVibNote').textContent = navigator.vibrate ? '' : 'Tu navegador no permite vibración (en iPhone no está disponible).';
    $('installBox').classList.toggle('hidden', !installEvent && !isIOS());
    if (isIOS() && !installEvent) { $('installText').textContent = 'En iPhone: toca Compartir y luego "Agregar a pantalla de inicio".'; $('btnInstall').classList.add('hidden'); }
  }
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone;
  let installEvent = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });
  $('btnInstall').addEventListener('click', async () => {
    if (!installEvent) return;
    installEvent.prompt();
    try { await installEvent.userChoice; } catch {}
    installEvent = null; paintSettings();
  });
  $('btnSettings').addEventListener('click', () => { paintSettings(); show('scrSettings'); });
  $('setSound').addEventListener('click', () => { muted = !muted; try { localStorage.setItem('serpentina_mute', muted ? '1' : '0'); } catch {} updateMute(); paintSettings(); });
  $('setMusic').addEventListener('click', () => { settings.music = !settings.music; saveSettings(); paintSettings();
    if (window.SerpMusic) { if (settings.music && !muted) SerpMusic.preview(); else SerpMusic.stop(); } });
  $('setVib').addEventListener('click', () => { settings.vib = !settings.vib; saveSettings(); paintSettings(); vib(40); });
  $('setDpad').addEventListener('click', () => { settings.dpad = !settings.dpad; saveSettings(); paintSettings(); });
  for (const b of document.querySelectorAll('[data-lang]')) {
    b.addEventListener('click', () => {
      if (settings.lang === b.dataset.lang) return;
      settings.lang = b.dataset.lang; saveSettings();
      location.reload();                                  // vuelve a cargar con el idioma nuevo
    });
  }
  $('btnTutoAgain').addEventListener('click', () => App.openTutorial && App.openTutorial(() => { paintSettings(); show('scrSettings'); }));
  $('btnHowto').addEventListener('click', () => App.openTutorial && App.openTutorial(goHome));

  // Instalar como app (sin conexión muestra al menos la portada)
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }

  // ---------- Canvas ----------
  const cv = $('game'), ctx = cv.getContext('2d');
  const mm = $('minimap'), mctx = mm.getContext('2d');
  let vw = 0, vh = 0, cell = 24, dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    vw = window.innerWidth; vh = window.innerHeight;
    cv.width = vw * dpr; cv.height = vh * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cell = Math.max(18, Math.min(32, Math.round(Math.min(vw, vh) / 24)));
  }
  window.addEventListener('resize', resize); resize();
  if (document.fonts && document.fonts.load) { document.fonts.load('20px Marker'); document.fonts.load('20px Bagel'); }

  // ---------- Estado ----------
  let game = null, session = null;
  let inputs = [], queue = [];
  let running = false, starting = false, paused = false, dead = false, finishing = false;
  let pauseTicks = [], pauseTimer = null, pauseEndsAt = 0, earnedPauses = Core.CONFIG.PAUSES_START;
  const pausesLeftNow = () => (mode === 'libre' ? Infinity
    : (game ? Core.pausesAllowed(game.elapsedMs) : Core.CONFIG.PAUSES_START) - pauseTicks.length);
  let last = 0, acc = 0, alpha = 1;
  let prevHead = 0, prevTail = 0;
  let particles = [], popups = [], confetti = [];
  let shake = 0, flash = 0;
  const demoCam = { x: W / 2, y: H / 2, t: 0 };
  const demoWorld = Core.createGame((Math.random() * 2 ** 32) >>> 0);

  const SNAKE_COLORS = ['#18c96b', '#ffd400', '#ff5fa2', '#2d5bff'];   // confeti
  let skin = Meta.SKINS[0];
  try { skin = Meta.SKINS.find((k) => k.id === localStorage.getItem('serpentina_skin')) || Meta.SKINS[0]; } catch {}
  const PAPER_ZONES = ['#f4f7ff', '#fff8dc', '#ffeef6', '#eafaf1', '#f4f7ff', '#eef2ff'];
  const zoneHash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) % PAPER_ZONES.length; };
  const wrapD = (d, n) => ((((d + n / 2) % n) + n) % n) - n / 2;
  const cxy = (idx) => [idx % W, (idx / W) | 0];
  const POWER_INFO = {
    [Core.MAGNET]: { key: 'magnet', icon: '🧲', name: '¡Imán!', color: '#ff5fa2' },
    [Core.SHIELD]: { key: 'shield', icon: '🛡️', name: '¡Escudo!', color: '#2d5bff' },
    [Core.SLOW]:   { key: 'slow',   icon: '🐌', name: '¡Más lento!', color: '#18c96b' },
    [Core.DOUBLE]: { key: 'double', icon: '×2', name: '¡Puntos x2!', color: '#8a4bff' },
  };
  const POWER_MAX = { magnet: Core.CONFIG.MAGNET_TICKS, slow: Core.CONFIG.SLOW_TICKS, double: Core.CONFIG.DOUBLE_TICKS };
  const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  const segColor = (ringIdx) => skin.colors[(ringIdx >> 1) % skin.colors.length];
  function lerpCell(a, b, t) {
    const [ax, ay] = cxy(a), [bx, by] = cxy(b);
    const dx = wrapD(bx - ax, W), dy = wrapD(by - ay, H);
    if (Math.abs(dx) + Math.abs(dy) > 1) return [bx, by];        // saltó por un portal
    return [ax + dx * t, ay + dy * t];
  }

  // ---------- Controles ----------
  const KEYS = { ArrowRight: 0, KeyD: 0, ArrowDown: 1, KeyS: 1, ArrowLeft: 2, KeyA: 2, ArrowUp: 3, KeyW: 3 };
  window.addEventListener('keydown', (e) => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (watching) { if (e.code === 'Escape') { e.preventDefault(); stopReplay(); } return; }
    if (e.code in KEYS) { e.preventDefault(); pushDir(KEYS[e.code]); return; }
    if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      if (running) pauseGame(false); else if (paused) resumeGame();
      return;
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      if (screen === 'scrHome') { e.preventDefault(); startGame('comp'); }
      else if (screen === 'scrOver') { e.preventDefault(); $('btnAgain').click(); }
      else if (screen === 'scrPause') { e.preventDefault(); resumeGame(); }
    }
  });
  let touch = null;
  cv.addEventListener('touchstart', (e) => { const t = e.touches[0]; touch = { x: t.clientX, y: t.clientY }; }, { passive: true });
  cv.addEventListener('touchmove', (e) => {
    if (!touch) return;
    const t = e.touches[0], dx = t.clientX - touch.x, dy = t.clientY - touch.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) {
      pushDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3));
      touch = { x: t.clientX, y: t.clientY };
    }
  }, { passive: true });
  // Flechas en pantalla (celular)
  for (const b of document.querySelectorAll('#dpad button')) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); pushDir(Number(b.dataset.d)); vib(6); });
  }
  function updateDpad() { $('dpad').classList.toggle('hidden', !(settings.dpad && running && !watching)); }
  function pushDir(d) {
    if (!running) return;
    const lastD = queue.length ? queue[queue.length - 1] : game.dir;
    if (d === lastD || (d + 2) % 4 === lastD) return;
    if (queue.length < 3) queue.push(d);
  }

  $('btnComp').addEventListener('click', () => startGame('comp'));
  $('btnLibre').addEventListener('click', () => startGame('libre'));
  $('btnDaily').addEventListener('click', () => startGame('daily'));
  $('btnTiempo').addEventListener('click', () => startGame('tiempo'));
  $('btnAgain').addEventListener('click', () => {
    if (lastMode === 'duel') return startGame('comp');
    if (lastMode !== 'daily') return startGame(lastMode);
    startGame(profile && profile.daily.triesLeft > 0 ? 'daily' : 'comp');
  });
  function setPlayDisabled(v) {
    for (const id of ['btnComp', 'btnLibre', 'btnTiempo', 'btnAgain']) $(id).disabled = v;
    if (v) $('btnDaily').disabled = true; else updateDailyButton();
  }
  $('btnHome').addEventListener('click', goHome);
  $('btnPause').addEventListener('click', () => { $('btnPause').blur(); pauseGame(false); });
  $('btnResume').addEventListener('click', resumeGame);
  $('btnQuit').addEventListener('click', () => endGame('quit'));
  $('btnPauseHome').addEventListener('click', () => endGame('quit', true));

  // ---------- Cuenta regresiva ----------
  async function countdown(labels) {
    const cd = $('countdown'); cd.classList.remove('hidden');
    for (const n of labels) {
      const go = n.startsWith('¡');
      cd.textContent = n; cd.classList.toggle('go', go);
      cd.classList.remove('tick'); void cd.offsetWidth; cd.classList.add('tick');
      beep(go ? 880 : 440, go ? 0.18 : 0.1);
      await sleep(go ? 450 : 1000);
    }
    cd.classList.add('hidden');
  }

  const PORTAL_COLORS = ['#8a4bff', '#38c6f4', '#ff5fa2', '#18c96b', '#ff8a00', '#2d5bff'];

  // ---------- Partida ----------
  async function startGame(m, opts = {}) {
    if (starting || running || paused || finishing || watching) return;
    if (!me) return goHome();
    let seen = true; try { seen = localStorage.getItem('serpentina_tuto') === '1'; } catch {}
    if (!seen && App.openTutorial) return App.openTutorial(() => startGame(m, opts));
    mode = ['daily', 'libre', 'duel', 'tiempo'].includes(m) ? m : 'comp';
    duelInfo = mode === 'duel' ? { id: opts.duelId, opponent: opts.opponent || 'tu amigo' } : null;
    starting = true;
    setPlayDisabled(true);
    try {
      session = await api('/api/start', { playerId: me.playerId, key: me.key, region: DETECTED, mode,
        duelId: duelInfo ? duelInfo.id : undefined });
    } catch (err) {
      starting = false; setPlayDisabled(false);
      if (err.status === 401) { forgetMe(); goHome(); return toast('Tu sesión en este equipo se cerró. Entra con tu código.'); }
      toast(err.message); loadProfile(); return;
    }
    lastMode = mode;
    if (mode === 'daily' && profile) { profile.daily.triesLeft = session.triesLeft; profile.daily.tries = 3 - session.triesLeft; }
    setModeLabel($('hudMode'), mode, mode === 'duel' ? 'vs ' + duelInfo.opponent : MODE_INFO[mode].chip);
    game = Core.createGame(session.seed);
    buildMinimapRocks();
    inputs = []; queue = []; particles = []; popups = []; confetti = [];
    shake = 0; flash = 0; acc = 0; alpha = 1; dead = false;
    pauseTicks = []; earnedPauses = Core.CONFIG.PAUSES_START; updatePauseChip();
    prevHead = game.body[game.head]; prevTail = game.body[game.tail];
    hideOverlay(); updateHud(); updatePowersHud();
    $('hudTimeNote').classList.toggle('hidden', mode !== 'tiempo'); updateTimeHud();
    await countdown(['3', '2', '1', '¡Ya!']);
    starting = false; setPlayDisabled(false);
    running = true; last = performance.now();
    updateDpad();
    if (settings.music && window.SerpMusic) SerpMusic.start();
  }

  function updatePauseChip() {
    const left = pausesLeftNow();
    $('pauseLeft').textContent = left === Infinity ? '∞' : left;
    $('btnPause').setAttribute('aria-disabled', String(left === 0));
    $('btnPause').style.opacity = left === 0 ? '.5' : '1';
  }

  function pauseGame(auto) {
    if (!running || starting) return;
    if (pausesLeftNow() <= 0) {
      if (auto) endGame('hidden');
      else toast(Core.pausesAllowed(game.elapsedMs) >= Core.CONFIG.PAUSES_MAX
        ? 'Ya usaste todas tus pausas' : 'Sin pausas por ahora: ganas una cada 3 minutos');
      return;
    }
    running = false; paused = true; queue = [];
    pauseTicks.push(game.tick); updatePauseChip();
    updateDpad(); if (window.SerpMusic) SerpMusic.stop();
    const limit = mode === 'libre' ? LIBRE_PAUSE_MS : PAUSE_MS;
    if (mode === 'libre') {
      $('pauseInfo').textContent = 'Pausa libre: vuelve cuando quieras, tienes hasta 1 hora.';
    } else {
      const left = pausesLeftNow();
      const more = Core.pausesAllowed(game.elapsedMs) < Core.CONFIG.PAUSES_MAX ? ' Ganas una más cada 3 minutos.' : '';
      $('pauseInfo').textContent = (left === 0 ? 'No te quedan pausas por ahora.'
        : `Te quedan ${left} pausa${left === 1 ? '' : 's'}.`) + more;
    }
    show('scrPause');
    pauseEndsAt = Date.now() + limit;
    $('pauseBar').style.transform = 'scaleX(1)';
    clearInterval(pauseTimer);
    pauseTimer = setInterval(() => {
      const left = pauseEndsAt - Date.now();
      $('pauseBar').style.transform = `scaleX(${Math.max(0, left / limit)})`;
      if (left <= 0) { clearInterval(pauseTimer); endGame('timeout'); }
    }, 200);
  }

  async function resumeGame() {
    if (!paused || starting) return;
    clearInterval(pauseTimer);
    paused = false; starting = true;
    hideOverlay();
    await countdown(['3', '2', '1']);
    starting = false; running = true; last = performance.now();
    updateDpad(); if (settings.music && window.SerpMusic) SerpMusic.start();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && running) pauseGame(true);
  });

  async function endGame(reason, goHomeAfter = false) {
    if (!game || finishing) return;
    finishing = true;
    running = false; paused = false; starting = false;
    clearInterval(pauseTimer);
    $('countdown').classList.add('hidden');
    $('hudCombo').classList.add('hidden');
    updateDpad();
    if (window.SerpMusic) SerpMusic.stop();

    const payload = {
      playerId: me.playerId, key: me.key, sessionId: session.sessionId,
      ticks: game.tick, inputs, pauses: pauseTicks,
    };
    const request = game.tick > 0 ? api('/api/finish', payload) : Promise.reject(new Error('No alcanzaste a moverte'));

    if (reason === 'time') {
      beep(880, 0.12); setTimeout(() => beep(1175, 0.25, 0.06, 'triangle'), 130);
      vib([40, 60, 40]);
      $('burstText').textContent = '¡TIEMPO!';
      $('burst').classList.remove('hidden');
      await sleep(reduceMotion ? 300 : 900);
      $('burst').classList.add('hidden');
    }
    if (reason === 'dead') {
      vib([90, 50, 140]);
      dead = true; explodeSnake();
      shake = reduceMotion ? 0 : 18; flash = 1;
      beep(120, 0.35, 0.08, 'sawtooth');
      const words = ['¡PUM!', '¡ZAS!', '¡CRASH!', '¡PAF!'];
      $('burstText').textContent = words[(Math.random() * words.length) | 0];
      $('burst').classList.remove('hidden');
      await sleep(reduceMotion ? 300 : 950);
      $('burst').classList.add('hidden');
    }

    if (goHomeAfter) {
      request.then(() => loadProfile()).catch(() => {});
      finishing = false;
      goHome();
      return;
    }

    const titles = { dead: '¡Chocaste!', quit: 'Partida terminada', timeout: 'Se acabó la pausa', hidden: 'Saliste del juego', time: '¡Se acabó el tiempo!' };
    const stamp = $('overStamp');
    stamp.textContent = titles[reason] || 'Fin';
    stamp.classList.remove('win');
    setModeLabel($('overMode'), mode, mode === 'duel' ? 'Reto a ' + duelInfo.opponent : MODE_INFO[mode].tag);
    $('overAch').classList.add('hidden');
    lastShare = null; $('btnShare').classList.add('hidden');
    $('overProg').classList.add('hidden'); $('overProg').textContent = '';
    setAgainLabel();
    $('overScore').textContent = fmtN(game.score);
    fillStats({ length: game.len, eaten: game.eaten, golds: game.golds });
    $('recordFill').style.width = '0';
    $('recordText').textContent = '';
    $('overRanks').textContent = '';
    $('overMsg').textContent = 'Revisando tu partida en el servidor…';
    show('scrOver');

    try {
      const r = await request;
      const before = unlockedSkinIds(profile);
      animateNumber($('overScore'), r.score);
      fillStats(r);
      if (profile && (mode === 'comp' || mode === 'libre')) profile.best[mode] = Math.max(profile.best[mode] || 0, r.best || 0);
      lastShare = { mode, score: r.score, record: !!r.record, rank: r.ranks && r.ranks.world };
      if (r.score > 0) $('btnShare').classList.remove('hidden');
      if (profile && r.daily) { profile.daily.triesLeft = r.daily.triesLeft; profile.daily.best = r.best; }
      if (profile) profile.games = (profile.games || 0) + 1;
      const best = r.best || 0;
      if (mode === 'duel' && r.duel) {
        const dv = r.duel, op = dv.opponent;
        const txt = { waiting: `Listo. Ahora le toca a ${op}. Te avisamos el resultado en 👥 Amigos.`,
          win: `¡Le ganaste a ${op}! ${fmtN(dv.myScore)} contra ${fmtN(dv.theirScore)}.`,
          lose: `${op} te ganó: ${fmtN(dv.theirScore)} contra tus ${fmtN(dv.myScore)}.`,
          tie: `¡Empate con ${op}! Los dos hicieron ${fmtN(dv.myScore)}.` }[dv.state] || '';
        stamp.textContent = { win: '¡Ganaste!', lose: 'Perdiste', tie: 'Empate', waiting: 'Reto enviado' }[dv.state] || 'Reto';
        if (dv.state === 'win') { stamp.classList.add('win'); celebrate(); }
        $('recordFill').style.width = dv.state === 'win' ? '100%' : dv.theirScore ? Math.min(100, Math.round(r.score / dv.theirScore * 100)) + '%' : '0';
        $('recordText').textContent = txt;
      } else if (r.record) {
        stamp.textContent = mode === 'daily' ? '¡Mejor de hoy!' : '¡Nuevo récord!'; stamp.classList.add('win');
        stamp.style.animation = 'none'; void stamp.offsetWidth; stamp.style.animation = '';
        $('recordFill').style.width = '100%';
        $('recordText').textContent = r.prevBest > 0
          ? `Superaste tu récord ${MODE_INFO[mode].name} de ${fmtN(r.prevBest)} puntos.`
          : (mode === 'daily' ? 'Tu primer puntaje en el reto de hoy.' : `Tu primer récord en modo ${MODE_INFO[mode].name}.`);
        celebrate(); beep(990, 0.25, 0.06, 'triangle');
      } else if (best > 0) {
        $('recordFill').style.width = Math.round((r.score / best) * 100) + '%';
        $('recordText').textContent = `Te faltaron ${fmtN(best - r.score)} puntos para tu récord ${MODE_INFO[mode].name} (${fmtN(best)}).`;
      } else {
        $('recordText').textContent = 'Come algo para aparecer en el ranking.';
      }
      $('overRanks').textContent = '';
      const when = mode === 'daily' ? ' hoy' : '';
      if (r.ranks && r.ranks.world) addRankTag(`🌍 Puesto ${fmtN(r.ranks.world)} de ${fmtN(r.ranks.worldTotal)}${when} en el mundo`);
      if (r.week && r.week.record) addRankTag(`📆 Tu mejor de la semana: ${fmtN(r.week.best)}`);
      if (r.ranks && r.ranks.country) addRankTag(`${flag(REGION)} Puesto ${fmtN(r.ranks.country)} de ${fmtN(r.ranks.countryTotal)}${when} en ${countryName(REGION)}`);
      setAgainLabel();
      showProgress(r.progress);
      showNewAchievements(r.newAchievements || []);
      const newSkins = profile ? Meta.SKINS.filter((k) => !before.has(k.id) && isUnlocked(k, profile)) : [];
      showNewSkins(newSkins);
      $('overMsg').textContent = '✓ Puntaje revisado y guardado';
    } catch (err) {
      $('overMsg').textContent = `✗ ${err.message}. Este puntaje no se guardó.`;
    }
    finishing = false;
  }

  function setAgainLabel() {
    const b = $('btnAgain');
    if (mode === 'duel') { b.textContent = 'Jugar competitivo'; return; }
    if (mode !== 'daily') { b.textContent = 'Jugar otra vez'; return; }
    const left = profile ? profile.daily.triesLeft : 0;
    b.textContent = left > 0 ? `Otro intento (${left})` : 'Jugar competitivo';
  }

  // Experiencia, recortes, misiones y temporada ganados en la partida
  function showProgress(pr) {
    if (!pr) return;
    const box = $('overProg'); box.textContent = '';
    const line = (cls, text) => { const p = document.createElement('p'); p.className = cls; p.textContent = text; box.append(p); return p; };
    const top = line('prog-main', `+${fmtN(pr.xp)} XP · +${fmtN(pr.scraps)} ✂️`);
    const bar = document.createElement('span'); bar.className = 'lvl-bar'; const fill = document.createElement('i');
    fill.style.width = pr.level.need ? Math.round(pr.level.into / pr.level.need * 100) + '%' : '100%';
    bar.append(fill); top.append(' · Nivel ' + pr.level.level, bar);
    if (pr.levelUp) line('prog-up', `⭐ ¡Subiste a nivel ${pr.levelUp.level}! +${fmtN(pr.levelUp.scraps)} ✂️`);
    for (const m of pr.missions) line('prog-mis', `✅ Misión: ${m.text} (+${m.scraps} ✂️)`);
    if (pr.bonus) line('prog-mis', `🎉 ¡Cumpliste las 3 misiones! +${pr.bonus} ✂️`);
    for (const t of pr.seasonRewards) line('prog-mis', `🏅 Temporada ${fmtN(t.points)} pts: +${t.scraps} ✂️${t.hat ? ' y el gorro ' + t.hat : ''}`);
    box.classList.remove('hidden');
    if (profile && profile.progress) {
      Object.assign(profile.progress, { xp: profile.progress.xp + pr.xp, level: pr.level.level, into: pr.level.into,
        need: pr.level.need, scraps: pr.totalScraps });
      profile.progress.missions.done += pr.missions.length;
      profile.progress.season.points = pr.season.points;
    }
    if (pr.levelUp || pr.missions.length) beep(1046, 0.18, 0.05, 'triangle');
  }

  // Compartir puntaje (en el celular abre WhatsApp, etc.; en PC lo copia)
  let lastShare = null;
  $('btnShare').addEventListener('click', async () => {
    if (!lastShare) return;
    const where = { comp: 'en modo competitivo', libre: 'en modo libre', daily: 'en el reto de hoy', duel: 'en un reto' }[lastShare.mode];
    const extra = lastShare.rank ? ` (puesto ${lastShare.rank} del mundo)` : '';
    const text = `🐍 Hice ${fmtN(lastShare.score)} puntos ${where} en Serpentina${extra}. ¿Me superas?`;
    const url = location.origin + '/';
    try {
      if (navigator.share) { await navigator.share({ title: 'Serpentina', text, url }); return; }
      await navigator.clipboard.writeText(text + ' ' + url);
      toast('Copiado. Pégalo donde quieras.');
    } catch (err) {
      if (err && err.name !== 'AbortError') toast('No se pudo compartir.');
    }
  });

  function fillStats(r) {
    $('stLen').textContent = fmtN(r.length);
    $('stEat').textContent = fmtN(r.eaten);
    $('stGold').textContent = fmtN(r.golds);
    const s = Math.round(game.elapsedMs / 1000);
    $('stTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    $('stSpeed').textContent = (Core.CONFIG.BASE_MS / Core.tickMs(game)).toFixed(1) + 'x';
  }
  function addRankTag(text) {
    const t = document.createElement('span'); t.className = 'tag'; t.textContent = text; $('overRanks').append(t);
  }
  function animateNumber(el, to) {
    if (reduceMotion) { el.textContent = fmtN(to); return; }
    const t0 = performance.now(), dur = 900;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmtN(Math.round(to * e));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---------- Bucle ----------
  function doTick() {
    while (queue.length) {
      const d = queue.shift();
      if (Core.setDir(game, d)) { inputs.push([game.tick, d]); break; }
    }
    prevHead = game.body[game.head];
    prevTail = game.body[game.tail];
    Core.step(game);
    let sound = null;
    for (const ev of game.events) {
      const [x, y] = cxy(ev.i);
      if (ev.t === 'eat' || ev.t === 'gold') {
        const gold = ev.t === 'gold', dbl = ev.pts > (gold ? 50 : 10);
        paperBurst(x + 0.5, y + 0.5, gold ? SNAKE_COLORS : ['#ff4b2b', '#ffd400'], gold ? 26 : (ev.pulled ? 6 : 10));
        popups.push({ x: x + 0.5, y: y + 0.2, text: '+' + ev.pts, color: dbl ? '#8a4bff' : gold ? '#ffd400' : '#ff4b2b',
          life: 1, rot: (Math.random() - 0.5) * 0.5, small: ev.pulled });
        if (ev.combo > combo && !ev.pulled) {
          popups.push({ x: x + 0.5, y: y - 0.7, text: 'COMBO x' + ev.combo, color: '#ff5fa2', life: 1.2, rot: -0.15 });
          comboFlash = 1;
        }
        combo = ev.combo;
        sound = sound || (gold ? 'gold' : 'eat');
      } else if (ev.t === 'power') {
        const info = POWER_INFO[ev.p];
        paperBurst(x + 0.5, y + 0.5, [info.color, '#ffffff', '#ffd400'], 22);
        popups.push({ x: x + 0.5, y: y - 0.3, text: T(info.name), color: info.color, life: 1.3, rot: (Math.random() - 0.5) * 0.3 });
        sound = 'power';
      } else if (ev.t === 'portal') {
        const [ox, oy] = cxy(ev.o);
        paperBurst(x + 0.5, y + 0.5, PORTAL_COLORS, 14); paperBurst(ox + 0.5, oy + 0.5, PORTAL_COLORS, 14);
        popups.push({ x: ox + 0.5, y: oy - 0.4, text: T('¡Zuum!'), color: '#8a4bff', life: 1, rot: 0.1 });
        sound = sound || 'portal';
      } else if (ev.t === 'shield') {
        paperBurst(x + 0.5, y + 0.5, ['#c8a27a', '#a8805a', '#ffffff'], 18);
        popups.push({ x: x + 0.5, y: y - 0.3, text: T('¡CRACK!'), color: '#c8a27a', life: 1.2, rot: -0.2 });
        if (!reduceMotion) shake = Math.max(shake, 7);
        clearMinimapRock(ev.i);
        sound = 'shield';
      }
    }
    if (sound === 'gold') { beep(1200 + combo * 60, 0.08, 0.05, 'triangle'); vib(20); }
    else if (sound === 'eat') { beep(660 + combo * 70, 0.08, 0.05); vib(8); }
    else if (sound === 'portal') { beep(300, 0.12, 0.05, 'sine'); setTimeout(() => beep(900, 0.12, 0.05, 'sine'), 90); vib(15); }
    else if (sound === 'power') { beep(520, 0.08, 0.05, 'triangle'); setTimeout(() => beep(780, 0.08, 0.05, 'triangle'), 80); setTimeout(() => beep(1040, 0.12, 0.05, 'triangle'), 160); }
    else if (sound === 'shield') { beep(180, 0.2, 0.08, 'sawtooth'); vib(60); }
    if (sound === 'power') vib([15, 30, 15]);
    if (game.tick - game.lastEatTick > Core.CONFIG.COMBO_TICKS) combo = 0;
    updateComboHud();
    if (game.events.length) updateHud(true);
    updatePowersHud();
    const allowed = Core.pausesAllowed(game.elapsedMs);
    if (mode === 'tiempo') updateTimeHud();
    if (!watching && mode !== 'libre' && allowed > earnedPauses) {
      earnedPauses = allowed; updatePauseChip();
      toast('⏸ ¡Ganaste una pausa extra!'); beep(990, 0.1, 0.04, 'triangle');
    }
  }
  // Combo: se ve mientras dura la racha, con una barrita que se vacía
  let combo = 0, comboFlash = 0;
  function updateComboHud() {
    const el = $('hudCombo');
    if (!game || combo < 1 || watching === 'ended') { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    $('hudComboN').textContent = 'x' + combo;
    const left = 1 - (game.tick - game.lastEatTick) / Core.CONFIG.COMBO_TICKS;
    $('hudComboBar').style.transform = `scaleX(${Math.max(0, left)})`;
  }
  function updateTimeHud() {
    if (!game || mode !== 'tiempo') return;
    const ms = Core.timeLeftMs(game), sec = Math.ceil(ms / 1000);
    $('hudTime').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    $('hudTimeNote').classList.toggle('hurry', sec <= 10);
  }
  function updatePowersHud() {
    for (const el of document.querySelectorAll('.pw')) {
      const k = el.dataset.k, v = game ? game.fx[k] : 0;
      el.classList.toggle('hidden', !(v > 0));
      const bar = el.querySelector('i');
      if (bar && v > 0) bar.style.transform = `scaleX(${v / POWER_MAX[k]})`;
    }
  }
  function updateHud(bump) {
    $('hudScore').textContent = fmtN(game.score);
    $('hudLen').textContent = game.len;
    $('hudSpeed').textContent = (Core.CONFIG.BASE_MS / Core.tickMs(game)).toFixed(1) + 'x';
    if (bump && !reduceMotion) {
      const n = $('hudScore').parentElement;
      n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (running) {
      let dt = now - last; last = now;
      if (dt > 1000) dt = 1000;
      acc += dt;
      let n = 0;
      const timeUp = () => mode === 'tiempo' && Core.timeLeftMs(game) <= 0;
      while (game.alive && n < 12 && !timeUp()) {
        const ms = Core.tickMs(game);
        if (acc < ms) break;
        acc -= ms; doTick(); n++;
      }
      alpha = game.alive && !timeUp() ? Math.min(1, acc / Core.tickMs(game)) : 1;
      if (!game.alive) endGame('dead');
      else if (timeUp()) endGame('time');
    } else if (watching === 'play') {
      let dt = now - last; last = now;
      if (dt > 1000) dt = 1000;
      acc += dt * replay.speed;
      let n = 0;
      while (game.alive && game.tick < replay.ticks && n < 40) {
        const ms = Core.tickMs(game);
        if (acc < ms) break;
        acc -= ms;
        if (replay.k < replay.inputs.length && replay.inputs[replay.k][0] === game.tick) {
          queue = [replay.inputs[replay.k][1]]; replay.k++;
        }
        doTick(); n++;
      }
      alpha = game.alive && game.tick < replay.ticks ? Math.min(1, acc / Core.tickMs(game)) : 1;
      $('rpProgress').style.transform = `scaleX(${game.tick / replay.ticks})`;
      if (!game.alive || game.tick >= replay.ticks) endReplay();
    }
    if (comboFlash > 0) comboFlash = Math.max(0, comboFlash - 0.04);
    if (running && combo > 0) updateComboHud();
    render(now);
  }

  // ---------- Repeticiones (ver el récord de otro jugador) ----------
  let watching = null, replay = null, savedLook = null;
  async function watchReplay(name, rmode, back) {
    if (running || starting || finishing || paused) return;
    let d;
    try { d = await api(`/api/replay?mode=${encodeURIComponent(rmode)}&name=${encodeURIComponent(name)}`); }
    catch (err) { toast(err.message); return; }
    savedLook = { skin, hat: myHat, mode };
    skin = Meta.SKINS.find((k) => k.id === d.skin) || Meta.SKINS[0];
    myHat = d.hat || null;
    mode = d.mode;
    replay = { ...d, k: 0, speed: 1, back: back || goHome };
    game = Core.createGame(d.seed);
    buildMinimapRocks();
    queue = []; particles = []; popups = []; confetti = []; combo = 0;
    shake = 0; flash = 0; acc = 0; alpha = 1; dead = false;
    prevHead = game.body[game.head]; prevTail = game.body[game.tail];
    $('rpName').textContent = `${d.name} · ${fmtN(d.score)} pts`;
    for (const b of document.querySelectorAll('.rp-speed')) b.classList.toggle('active', b.dataset.s === '1');
    $('replayBar').classList.remove('hidden'); $('rpEnd').classList.add('hidden');
    hideOverlay(); $('hud').classList.add('replay');
    $('hudTimeNote').classList.toggle('hidden', mode !== 'tiempo');
    $('btnPause').classList.add('hidden');
    updateHud(); updatePowersHud(); updateTimeHud();
    watching = 'play'; last = performance.now();
  }
  function endReplay() {
    watching = 'ended';
    if (!game.alive) { explodeSnake(); shake = reduceMotion ? 0 : 10; }
    $('rpEnd').classList.remove('hidden');
  }
  function stopReplay() {
    if (!watching) return;
    watching = null;
    skin = savedLook.skin; myHat = savedLook.hat; mode = savedLook.mode;
    $('replayBar').classList.add('hidden'); $('hud').classList.remove('replay'); $('btnPause').classList.remove('hidden');
    game = null;
    const back = replay.back; replay = null;
    back();
  }
  for (const b of document.querySelectorAll('.rp-speed')) {
    b.addEventListener('click', () => {
      replay.speed = Number(b.dataset.s);
      for (const x of document.querySelectorAll('.rp-speed')) x.classList.toggle('active', x === b);
    });
  }
  $('rpExit').addEventListener('click', stopReplay);
  $('rpAgain').addEventListener('click', () => { const r = replay; watching = null; skin = savedLook.skin; myHat = savedLook.hat; mode = savedLook.mode;
    $('replayBar').classList.add('hidden'); watchReplay(r.name, r.mode, r.back); });

  // ---------- Papelitos ----------
  function paperBurst(x, y, colors, n) {
    if (reduceMotion) n = Math.min(n, 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 0.04 + Math.random() * 0.1;
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.04, g: 0.004,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
        w: 0.25 + Math.random() * 0.2, h: 0.14 + Math.random() * 0.1,
        color: colors[(Math.random() * colors.length) | 0], life: 1, decay: 0.018 + Math.random() * 0.01 });
    }
  }
  function explodeSnake() {
    let i = game.tail, count = 0;
    const step = Math.max(1, Math.floor(game.len / 120));
    for (let k = 0; k < game.len; k++) {
      if (k % step === 0) {
        const [x, y] = cxy(game.body[i]);
        const a = Math.random() * Math.PI * 2, v = 0.05 + Math.random() * 0.16;
        particles.push({ x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.08, g: 0.006,
          rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.5, w: 0.55, h: 0.4,
          color: segColor(i), life: 1, decay: 0.012 + Math.random() * 0.01 });
        count++;
      }
      i = (i + 1) % N;
    }
  }
  function celebrate() {
    if (reduceMotion) return;
    for (let i = 0; i < 140; i++) {
      confetti.push({ x: vw / 2 + (Math.random() - 0.5) * 120, y: vh * 0.35, vx: (Math.random() - 0.5) * 14,
        vy: -6 - Math.random() * 10, g: 0.35, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
        w: 10 + Math.random() * 8, h: 6 + Math.random() * 5, color: SNAKE_COLORS[i % 4], life: 1 });
    }
  }

  // ---------- Dibujo ----------
  function render(now) {
    let camX, camY;
    if (game) {
      const [hx, hy] = lerpCell(prevHead, game.body[game.head], alpha);
      camX = hx + 0.5; camY = hy + 0.5;
    } else {
      demoCam.t += 0.004;
      demoCam.x = (demoCam.x + 0.03 + W) % W; demoCam.y = (demoCam.y + Math.sin(demoCam.t) * 0.02 + H) % H;
      camX = demoCam.x; camY = demoCam.y;
    }
    const grid = (game || demoWorld).grid;
    const cxp = vw / 2, cyp = vh / 2;

    ctx.save();
    if (shake > 0) { ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake *= 0.88; if (shake < 0.5) shake = 0; }

    const halfX = Math.ceil(vw / cell / 2) + 2, halfY = Math.ceil(vh / cell / 2) + 2;
    const bx = Math.floor(camX), by = Math.floor(camY);
    const rocks = [], foods = [], golds = [], pows = [], portals = [];
    const pairOf = (game || demoWorld).portalPair;

    // 1) papel de colores por zonas
    for (let gy = -halfY; gy <= halfY; gy++) {
      const wy = (((by + gy) % H) + H) % H;
      const sy = cyp + (by + gy - camY) * cell;
      for (let gx = -halfX; gx <= halfX; gx++) {
        const wx = (((bx + gx) % W) + W) % W;
        const sx = cxp + (bx + gx - camX) * cell;
        ctx.fillStyle = PAPER_ZONES[zoneHash(wx >> 4, wy >> 4)];
        ctx.fillRect(sx, sy, cell + 1, cell + 1);
        const v = grid[wy * W + wx];
        if (v === Core.ROCK) rocks.push(sx, sy);
        else if (v === Core.FOOD) foods.push(sx, sy);
        else if (v === Core.GOLD) golds.push(sx, sy);
        else if (v === Core.PORTAL) portals.push(sx, sy, pairOf ? pairOf.get(wy * W + wx) : 0);
        else if (v >= Core.MAGNET) pows.push(sx, sy, v);
      }
    }
    // 2) cuadrícula de cuaderno
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(45, 91, 255, .16)';
    ctx.beginPath();
    for (let gx = -halfX; gx <= halfX; gx++) { const x = Math.round(cxp + (bx + gx - camX) * cell) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, vh); }
    for (let gy = -halfY; gy <= halfY; gy++) { const y = Math.round(cyp + (by + gy - camY) * cell) + 0.5; ctx.moveTo(0, y); ctx.lineTo(vw, y); }
    ctx.stroke();
    // líneas de corte cada 16 casillas (bordes de cada hoja)
    ctx.strokeStyle = 'rgba(0, 0, 0, .18)'; ctx.setLineDash([8, 6]); ctx.beginPath();
    for (let gx = -halfX; gx <= halfX; gx++) {
      if ((((bx + gx) % 16) + 16) % 16 !== 0) continue;
      const x = Math.round(cxp + (bx + gx - camX) * cell) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, vh);
    }
    for (let gy = -halfY; gy <= halfY; gy++) {
      if ((((by + gy) % 16) + 16) % 16 !== 0) continue;
      const y = Math.round(cyp + (by + gy - camY) * cell) + 0.5; ctx.moveTo(0, y); ctx.lineTo(vw, y);
    }
    ctx.stroke(); ctx.setLineDash([]);

    // 3) cajas de cartón (obstáculos)
    const sh = Math.max(3, cell * 0.14);
    ctx.fillStyle = '#000';
    for (let i = 0; i < rocks.length; i += 2) ctx.fillRect(rocks[i] + 2 + sh, rocks[i + 1] + 2 + sh, cell - 3, cell - 3);
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#000';
    for (let i = 0; i < rocks.length; i += 2) {
      const x = rocks[i] + 2, y = rocks[i + 1] + 2, s = cell - 3;
      ctx.fillStyle = '#c8a27a'; ctx.fillRect(x, y, s, s); ctx.strokeRect(x, y, s, s);
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x + s * 0.42, y + 2, s * 0.16, s - 4); // cinta de la caja
    }

    // 3b) portales: remolinos de papel del color de su pareja
    for (let i = 0; i < portals.length; i += 3) {
      const x = portals[i] + cell / 2, y = portals[i + 1] + cell / 2, col = PORTAL_COLORS[portals[i + 2] % PORTAL_COLORS.length];
      const rot = reduceMotion ? 0 : now / 500;
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x + sh * 0.6, y + sh * 0.6, cell * 0.52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, cell * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#000'; ctx.stroke();
      ctx.lineWidth = Math.max(2, cell * 0.09); ctx.strokeStyle = '#fff';
      for (let k = 0; k < 3; k++) {
        ctx.beginPath(); ctx.arc(x, y, cell * (0.14 + k * 0.11), rot + k * 2.1, rot + k * 2.1 + Math.PI * 1.1); ctx.stroke();
      }
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x, y, cell * 0.08, 0, Math.PI * 2); ctx.fill();
    }

    // 4) comida: stickers rojos
    const pulse = reduceMotion ? 1 : 0.9 + Math.sin(now / 200) * 0.08;
    for (let i = 0; i < foods.length; i += 2) {
      const x = foods[i] + cell / 2, y = foods[i + 1] + cell / 2, r = cell * 0.3 * pulse;
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x + sh * 0.7, y + sh * 0.7, r + 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff4b2b'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.ellipse(x - r * 0.32, y - r * 0.36, r * 0.28, r * 0.17, -0.6, 0, Math.PI * 2); ctx.fill();
    }
    // 5) estrellas doradas
    const spin = reduceMotion ? 0 : now / 900;
    for (let i = 0; i < golds.length; i += 2) {
      const x = golds[i] + cell / 2, y = golds[i + 1] + cell / 2, r = cell * 0.52 * pulse;
      ctx.fillStyle = '#000'; starPath(x + sh * 0.7, y + sh * 0.7, r, spin); ctx.fill();
      ctx.fillStyle = '#ffd400'; starPath(x, y, r, spin); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#000'; ctx.stroke();
    }

    // 5b) poderes: stickers cuadrados con su ícono
    for (let i = 0; i < pows.length; i += 3) {
      const info = POWER_INFO[pows[i + 2]];
      const bob = reduceMotion ? 0 : Math.sin(now / 260 + pows[i] * 0.05) * cell * 0.06;
      const x = pows[i] + cell / 2, y = pows[i + 1] + cell / 2 + bob, r = cell * 0.48;
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.12);
      ctx.fillStyle = '#000'; roundRectPath(-r + sh * 0.7, -r + sh * 0.7, r * 2, r * 2, 5); ctx.fill();
      ctx.fillStyle = info.color; roundRectPath(-r, -r, r * 2, r * 2, 5); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#000'; ctx.stroke();
      ctx.fillStyle = '#fff'; roundRectPath(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44, 4); ctx.fill();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (info.key === 'double') { ctx.fillStyle = '#000'; ctx.font = `${Math.round(cell * 0.6)}px Bagel, sans-serif`; ctx.fillText('×2', 0, cell * 0.03); }
      else { ctx.font = `${Math.round(cell * 0.62)}px ${EMOJI_FONT}`; ctx.fillText(info.icon, 0, cell * 0.04); }
      ctx.restore();
    }

    // 6) serpiente
    if (game && !dead) drawSnake(camX, camY, cxp, cyp, now);

    // 7) papelitos y "+10"
    drawParticles(camX, camY, cxp, cyp);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(cell * 1.05)}px Marker, sans-serif`; ctx.lineJoin = 'round';
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i]; p.y -= 0.025; p.life -= 0.018;
      if (p.life <= 0) { popups.splice(i, 1); continue; }
      const px = cxp + wrapD(p.x - camX, W) * cell, py = cyp + wrapD(p.y - camY, H) * cell;
      ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 1.6); ctx.translate(px, py); ctx.rotate(p.rot);
      if (p.small) ctx.scale(0.7, 0.7);
      ctx.lineWidth = 5; ctx.strokeStyle = '#000'; ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color; ctx.fillText(p.text, 0, 0); ctx.restore();
    }

    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.8})`; ctx.fillRect(-40, -40, vw + 80, vh + 80); flash *= 0.86; if (flash < 0.02) flash = 0; }
    ctx.restore();

    // confeti de récord (coordenadas de pantalla)
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i];
      c.vy += c.g; c.x += c.vx; c.y += c.vy; c.vx *= 0.99; c.rot += c.vr;
      if (c.y > vh + 40) { confetti.splice(i, 1); continue; }
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
      ctx.fillStyle = c.color; ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#000'; ctx.strokeRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }

    if (game && running) drawMinimap(now);
  }

  function roundRectPath(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  function starPath(x, y, r, rot) {
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = rot + (k * Math.PI) / 5 - Math.PI / 2, rr = k % 2 === 0 ? r : r * 0.48;
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawParticles(camX, camY, cxp, cyp) {
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#000';
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.vy += p.g; p.x += p.vx; p.y += p.vy; p.vx *= 0.97; p.rot += p.vr; p.life -= p.decay;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      const px = cxp + wrapD(p.x - camX, W) * cell, py = cyp + wrapD(p.y - camY, H) * cell;
      const w = p.w * cell, h = p.h * cell;
      ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 2); ctx.translate(px, py); ctx.rotate(p.rot);
      ctx.fillStyle = p.color; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }

  // Serpentina: cuentas de papel de colores con borde negro y sombra dura
  function drawSnake(camX, camY, cxp, cyp, now) {
    const pts = [], cols = [];
    if (prevTail !== game.body[game.tail]) {
      pts.push(lerpCell(prevTail, game.body[game.tail], alpha)); cols.push(segColor((game.tail - 1 + N) % N));
    }
    let i = game.tail;
    for (let k = 0; k < game.len - 1; k++) { pts.push(cxy(game.body[i])); cols.push(segColor(i)); i = (i + 1) % N; }
    pts.push(lerpCell(prevHead, game.body[game.head], alpha)); cols.push(segColor(game.head));

    // a pantalla + puntos intermedios para que se vea continua
    const sx = [], sy = [], sc = [];
    const margin = cell * 2;
    let px0 = null, py0 = null;
    for (let k = 0; k < pts.length; k++) {
      const x = cxp + wrapD(pts[k][0] + 0.5 - camX, W) * cell, y = cyp + wrapD(pts[k][1] + 0.5 - camY, H) * cell;
      if (px0 !== null && Math.abs(x - px0) <= cell * 1.5 && Math.abs(y - py0) <= cell * 1.5) {
        const mx = (x + px0) / 2, my = (y + py0) / 2;
        if (mx > -margin && mx < vw + margin && my > -margin && my < vh + margin) { sx.push(mx); sy.push(my); sc.push(cols[k - 1]); }
      }
      if (x > -margin && x < vw + margin && y > -margin && y < vh + margin) { sx.push(x); sy.push(y); sc.push(cols[k]); }
      px0 = x; py0 = y;
    }
    const R = cell * 0.44, O = Math.max(2.5, cell * 0.11), S = Math.max(3, cell * 0.15);
    const n = sx.length;
    ctx.fillStyle = 'rgba(0,0,0,.9)';
    for (let k = 0; k < n; k++) { ctx.beginPath(); ctx.arc(sx[k] + S, sy[k] + S, R + O, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#000';
    for (let k = 0; k < n; k++) { ctx.beginPath(); ctx.arc(sx[k], sy[k], R + O, 0, Math.PI * 2); ctx.fill(); }
    let lastCol = null;
    for (let k = 0; k < n; k++) {
      if (sc[k] !== lastCol) { ctx.fillStyle = sc[k]; lastCol = sc[k]; }
      ctx.beginPath(); ctx.arc(sx[k], sy[k], R, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (let k = 0; k < n; k += 2) { ctx.beginPath(); ctx.arc(sx[k] - R * 0.32, sy[k] - R * 0.34, R * 0.2, 0, Math.PI * 2); ctx.fill(); }

    // cabeza con ojos locos
    const hp = pts[pts.length - 1];
    const hx = cxp + wrapD(hp[0] + 0.5 - camX, W) * cell, hy = cyp + wrapD(hp[1] + 0.5 - camY, H) * cell;
    const HR = cell * 0.6;
    if (game.fx.magnet > 0) {
      ctx.save(); ctx.globalAlpha = 0.55; ctx.setLineDash([3, 7]); ctx.lineDashOffset = -now / 40;
      ctx.lineWidth = 3; ctx.strokeStyle = '#ff5fa2';
      ctx.beginPath(); ctx.arc(hx, hy, (Core.CONFIG.MAGNET_RADIUS + 0.5) * cell, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    if (game.fx.shield > 0) {
      ctx.save(); ctx.setLineDash([10, 6]); ctx.lineDashOffset = now / 30;
      ctx.lineWidth = 4; ctx.strokeStyle = '#2d5bff';
      ctx.beginPath(); ctx.arc(hx, hy, HR + cell * 0.42, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }
    ctx.fillStyle = 'rgba(0,0,0,.9)'; ctx.beginPath(); ctx.arc(hx + S, hy + S, HR + O, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = skin.head; ctx.beginPath(); ctx.arc(hx, hy, HR, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = O; ctx.strokeStyle = '#000'; ctx.stroke();

    const dx = Core.DX[game.dir], dy = Core.DY[game.dir], ex = -dy, ey = dx;
    if (((now / 240) | 0) % 3 === 0) {
      const tx = hx + dx * HR, ty = hy + dy * HR;
      ctx.strokeStyle = '#ff4b2b'; ctx.lineWidth = Math.max(2, cell * 0.08); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + dx * cell * 0.35, ty + dy * cell * 0.35);
      ctx.lineTo(tx + dx * cell * 0.5 + ex * cell * 0.1, ty + dy * cell * 0.5 + ey * cell * 0.1);
      ctx.moveTo(tx + dx * cell * 0.35, ty + dy * cell * 0.35);
      ctx.lineTo(tx + dx * cell * 0.5 - ex * cell * 0.1, ty + dy * cell * 0.5 - ey * cell * 0.1);
      ctx.stroke();
    }
    for (const s of [-1, 1]) {
      const er = cell * 0.24;
      const ox = hx + dx * cell * 0.14 + ex * s * cell * 0.27, oy = hy + dy * cell * 0.14 + ey * s * cell * 0.27;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ox, oy, er, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#000'; ctx.stroke();
      const wob = reduceMotion ? 0 : Math.sin(now / 85 + s * 2) * 0.35;
      const pr = er * 0.5;
      const px = ox + (dx * 0.4 + ex * wob) * er, py = oy + (dy * 0.4 + ey * wob) * er;
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill();
    }
    if (myHat && window.Hats) Hats.draw(ctx, myHat, hx, hy - HR * 0.55, HR, reduceMotion ? 0 : now);
  }

  // ---------- Minimapa ----------
  const MM = 170;
  const rockLayer = document.createElement('canvas'); rockLayer.width = MM; rockLayer.height = MM;
  const foodLayer = document.createElement('canvas'); foodLayer.width = MM; foodLayer.height = MM;
  let lastFoodScan = 0;
  function buildMinimapRocks() {
    const c = rockLayer.getContext('2d'), img = c.createImageData(MM, MM);
    for (let i = 0; i < N; i++) {
      if (game.grid[i] !== Core.ROCK) continue;
      const x = i % W, y = (i / W) | 0;
      const p = (((y * MM / H) | 0) * MM + ((x * MM / W) | 0)) * 4;
      img.data[p] = 168; img.data[p + 1] = 128; img.data[p + 2] = 90; img.data[p + 3] = 255;
    }
    c.putImageData(img, 0, 0); lastFoodScan = 0;
  }
  function clearMinimapRock(i) {
    const x = i % W, y = (i / W) | 0;
    rockLayer.getContext('2d').clearRect((x * MM / W) | 0, (y * MM / H) | 0, 1, 1);
  }
  function drawMinimap(now) {
    if (now - lastFoodScan > 500) {
      lastFoodScan = now;
      const c = foodLayer.getContext('2d'), img = c.createImageData(MM, MM);
      for (let i = 0; i < N; i++) {
        const v = game.grid[i];
        if (v < Core.FOOD) continue;
        const x = i % W, y = (i / W) | 0;
        const p = (((y * MM / H) | 0) * MM + ((x * MM / W) | 0)) * 4;
        if (v >= Core.MAGNET) { img.data[p] = 138; img.data[p + 1] = 75; img.data[p + 2] = 255; }
        else if (v === Core.GOLD) { img.data[p] = 230; img.data[p + 1] = 180; img.data[p + 2] = 0; }
        else { img.data[p] = 255; img.data[p + 1] = 75; img.data[p + 2] = 43; }
        img.data[p + 3] = 230;
      }
      c.putImageData(img, 0, 0);
    }
    mctx.fillStyle = '#fff'; mctx.fillRect(0, 0, MM, MM);
    mctx.drawImage(rockLayer, 0, 0); mctx.drawImage(foodLayer, 0, 0);
    const [hx, hy] = cxy(game.body[game.head]);
    const px = hx * MM / W, py = hy * MM / H;
    const rw = (vw / cell) * MM / W, rh = (vh / cell) * MM / H;
    mctx.strokeStyle = '#000'; mctx.lineWidth = 1.5; mctx.strokeRect(px - rw / 2, py - rh / 2, rw, rh);
    mctx.fillStyle = '#ffd400'; mctx.beginPath(); mctx.arc(px, py, 4.5, 0, Math.PI * 2); mctx.fill();
    mctx.lineWidth = 2; mctx.stroke();
  }

  // Puente para los módulos de amigos y clanes (public/social.js, public/clan.js)
  Object.assign(App, {
    $, api, show, toast, flag, countryName, regionLabel, fmtN, untilText, extraScreens, goHome, loadProfile, LOCALE,
    startGame: (m, opts) => startGame(m, opts),
    achievementsList: () => Meta.ACHIEVEMENTS,
    openSkins: () => openSkins(), setHat, updateProgressUI, headColor: () => skin.head, icon, settings, beep,
    skinsList: () => Meta.SKINS, POWER_COLORS: () => POWER_INFO,
  });
  // Datos que cambian: se leen siempre en vivo (Object.assign copiaría solo el valor de ahora)
  Object.defineProperties(App, {
    me: { get: () => me }, profile: { get: () => profile }, region: { get: () => REGION },
  });
  window.dispatchEvent(new Event('serpentina-lista'));

  goHome();
  requestAnimationFrame(frame);
})();
