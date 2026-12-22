/* SERPENTINA — tienda de gorros, misiones, temporada y estadísticas */
(() => {
  'use strict';
  const App = window.SerpApp;
  const { $, api, show, toast, flag, countryName, fmtN, untilText } = App;
  App.extraScreens(['scrShop', 'scrMissions', 'scrSeason', 'scrStats']);

  const auth = () => ({ playerId: App.me.playerId, key: App.me.key });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, onClick) => { const b = el('button', 'btn ' + cls, text); b.type = 'button'; b.addEventListener('click', onClick); return b; };
  const fmtTime = (ms) => { const m = Math.round(ms / 60000), h = Math.floor(m / 60); return h ? `${h} h ${m % 60} min` : `${m} min`; };

  // ---------- Tienda ----------
  let shopData = null;
  async function openShop() {
    if (!App.me) return App.goHome();
    $('shopMsg').textContent = '';
    try { shopData = await api('/api/shop', auth()); }
    catch (err) { toast(err.message); return; }
    renderShop();
    show('scrShop');
  }
  function renderShop() {
    const d = shopData;
    $('shopScraps').textContent = fmtN(d.scraps);
    $('shopLevel').textContent = d.level;
    const ul = $('hatGrid'); ul.textContent = '';
    const head = App.headColor();
    // "sin gorro" primero
    const none = el('li', 'hat' + (!d.hat ? ' current' : ''));
    const c0 = el('canvas', 'hat-cv'); c0.width = 120; c0.height = 104; Hats.preview(c0, null, head);
    none.append(c0, el('b', null, 'Sin gorro'));
    none.append(!d.hat ? el('span', 'skin-state', '✓ Así estás') : btn('btn-white btn-small', 'Quitar', () => equip(null)));
    ul.append(none);
    for (const h of d.hats) {
      const own = d.owned.includes(h.id), on = d.hat === h.id;
      const li = el('li', 'hat' + (on ? ' current' : '') + (!own ? ' locked' : ''));
      const cv = el('canvas', 'hat-cv'); cv.width = 120; cv.height = 104; Hats.preview(cv, h.id, head);
      li.append(cv, el('b', null, h.name));
      if (on) li.append(el('span', 'skin-state', '✓ Puesto'));
      else if (own) li.append(btn('btn-yellow btn-small', 'Ponérmelo', () => equip(h.id)));
      else if (h.season) li.append(el('span', 'skin-state', '🏅 Solo en la temporada'));
      else if (d.level < h.level) li.append(el('span', 'skin-state', `🔒 Nivel ${h.level} · ✂️ ${fmtN(h.price)}`));
      else {
        const b = btn(d.scraps >= h.price ? 'btn-green btn-small' : 'btn-white btn-small', `✂️ ${fmtN(h.price)}`, () => buy(h, b));
        if (d.scraps < h.price) b.title = `Te faltan ${h.price - d.scraps} recortes`;
        li.append(b);
      }
      ul.append(li);
    }
  }
  async function buy(h, b) {
    if (shopData.scraps < h.price) { $('shopMsg').textContent = `Te faltan ${fmtN(h.price - shopData.scraps)} recortes para ${h.name}.`; return; }
    b.disabled = true;
    try {
      const r = await api('/api/shop/buy', { ...auth(), id: h.id });
      toast(`¡Compraste ${h.name}!`);
      App.setHat(r.hat); App.loadProfile();
      shopData.scraps = r.scraps; shopData.owned.push(h.id); shopData.hat = r.hat;
      renderShop();
    } catch (err) { $('shopMsg').textContent = err.message; b.disabled = false; }
  }
  async function equip(id) {
    try {
      await api('/api/shop/equip', { ...auth(), id });
      App.setHat(id); shopData.hat = id; renderShop(); App.loadProfile();
    } catch (err) { $('shopMsg').textContent = err.message; }
  }
  for (const t of document.querySelectorAll('.shop-tab[data-go]')) {
    t.addEventListener('click', () => (t.dataset.go === 'hats' ? openShop() : App.openSkins()));
  }
  $('btnShop').addEventListener('click', openShop);

  // ---------- Misiones ----------
  async function openMissions() {
    if (!App.me) return App.goHome();
    let d;
    try { d = await api('/api/missions', auth()); }
    catch (err) { toast(err.message); return; }
    $('misNote').textContent = `Cambian cada día a medianoche (hora de Colombia). Nuevas en ${untilText(d.nextInMs)}.`;
    const ul = $('misList'); ul.textContent = '';
    for (const m of d.list) {
      const li = el('li', 'mis mis-' + m.tier + (m.done ? ' mis-done' : ''));
      const top = el('div', 'mis-top');
      top.append(el('span', 'mis-tier', m.tierLabel), el('b', null, m.text));
      const bar = el('div', 'mis-bar'); const fill = el('i'); fill.style.width = Math.round(m.progress / m.target * 100) + '%'; bar.append(fill);
      const foot = el('div', 'mis-foot');
      foot.append(el('span', null, m.done ? '✅ ¡Cumplida!' : `${fmtN(m.progress)} / ${fmtN(m.target)}`),
        el('span', null, `+${m.reward.scraps} ✂️ · +${m.reward.xp} XP`));
      li.append(top, bar, foot);
      ul.append(li);
    }
    $('misBonus').textContent = d.bonus ? `🎉 ¡Cumpliste las 3! Ya ganaste el premio extra de ${d.bonusScraps} ✂️.`
      : `Cumple las 3 y ganas ${d.bonusScraps} ✂️ extra.`;
    show('scrMissions');
  }
  $('btnMissions').addEventListener('click', openMissions);

  // ---------- Temporada ----------
  let seBack = null;
  async function openSeason(back) {
    if (!App.me) return App.goHome();
    seBack = back || App.goHome;
    let d;
    try { d = await api('/api/season', auth()); }
    catch (err) { toast(err.message); return; }
    $('seName').textContent = d.name;
    $('seNote').textContent = `Los puntos de temporada son la experiencia que ganas este mes. Termina en ${untilText(d.endsInMs)}.`;
    const me = $('seMe'); me.textContent = '';
    me.append(el('b', null, fmtN(d.points)), el('span', null, 'tus puntos'));
    const next = d.tiers.find((t) => d.points < t.points);
    if (next) me.append(el('small', null, `Te faltan ${fmtN(next.points - d.points)} para el siguiente premio`));
    const tr = $('seTrack'); tr.textContent = '';
    for (const t of d.tiers) {
      const li = el('li', 'se-tier' + (d.points >= t.points ? ' got' : ''));
      li.append(el('b', null, fmtN(t.points)), el('span', null, `+${t.scraps} ✂️`));
      if (t.hat) {
        const cv = el('canvas', 'se-hat'); cv.width = 64; cv.height = 56; Hats.preview(cv, t.hat, App.headColor());
        cv.title = t.hatName; li.append(cv, el('small', null, t.hatName));
      }
      if (d.points >= t.points) li.append(el('span', 'se-check', '✓'));
      tr.append(li);
    }
    const ol = $('seTop'); ol.textContent = '';
    if (!d.top.length) ol.append(el('li', 'empty', 'Nadie tiene puntos este mes todavía.'));
    d.top.forEach((row, i) => {
      const li = el('li', App.me && row.name === App.me.name ? 'me' : '');
      li.append(el('span', 'rank', String(i + 1)));
      const nm = el('span', 'nm');
      if (row.region && row.region !== 'XX') { const f = el('span', 'cc', flag(row.region)); f.title = countryName(row.region); nm.append(f); }
      const who = el('button', 'who', row.name); who.type = 'button';
      who.addEventListener('click', () => App.openProfile(row.name, () => openSeason(back)));
      nm.append(who); li.append(nm, el('b', 'sc', fmtN(row.score)));
      ol.append(li);
    });
    $('seRank').textContent = d.rank ? `Tú: puesto ${fmtN(d.rank)} de ${fmtN(d.total)} (${fmtN(d.points)} pts)` : 'Juega para entrar al ranking de la temporada.';
    const hi = $('seHistory'); hi.textContent = '';
    if (d.history.length) {
      hi.append(el('p', 'acc-h', 'Temporadas anteriores'));
      const ul = el('ul', 'se-hist');
      for (const h of d.history) ul.append(el('li', null, `${h.medal || '•'} ${h.name}: puesto ${fmtN(h.rank)} de ${fmtN(h.total)} (${fmtN(h.points)} pts)`));
      hi.append(ul);
    }
    show('scrSeason');
  }
  $('btnSeason').addEventListener('click', () => openSeason(openMissions));
  $('seBack').addEventListener('click', () => (seBack || App.goHome)());
  $('misSeason').addEventListener('click', (e) => { e.stopPropagation(); openSeason(App.goHome); });

  // ---------- Estadísticas ----------
  let stBack = null;
  async function openStats(back) {
    if (!App.me) return App.goHome();
    stBack = back || App.goHome;
    let d;
    try { d = await api('/api/stats', auth()); }
    catch (err) { toast(err.message); return; }
    const lv = $('stLevel'); lv.textContent = '';
    const bar = el('span', 'lvl-bar'); const fill = el('i'); fill.style.width = d.need ? Math.round(d.into / d.need * 100) + '%' : '100%'; bar.append(fill);
    lv.append(el('b', null, `Nivel ${d.level}`), bar, el('small', null, d.need ? `${fmtN(d.into)} / ${fmtN(d.need)} XP para el nivel ${d.level + 1}` : 'Nivel máximo'));
    const s = d.stats, dl = $('stList'); dl.textContent = '';
    const avg = s.games ? Math.round(s.score / s.games) : 0;
    const bm = s.byMode || {};
    const rows = [
      ['Partidas jugadas', fmtN(d.totalGames)],
      ['  Competitivo / Libre', `${fmtN(bm.comp || 0)} / ${fmtN(bm.libre || 0)}`],
      ['  Contrarreloj / Reto del día', `${fmtN(bm.tiempo || 0)} / ${fmtN(bm.daily || 0)}`],
      ['  Retos a amigos', fmtN(bm.duel || 0)],
      ['Récord competitivo', fmtN(d.best.comp)], ['Récord libre', fmtN(d.best.libre)],
      ['Récord contrarreloj', fmtN(d.best.tiempo || 0)],
      ['Puntos en total', fmtN(s.score)], ['Promedio por partida', fmtN(avg)],
      ['Serpiente más larga', fmtN(s.maxLen)], ['Combo máximo', s.maxCombo ? `x${fmtN(s.maxCombo)}` : '0'],
      ['Bocados comidos', fmtN(s.eaten)], ['Bocados dorados', fmtN(s.golds)],
      ['Poderes usados', fmtN(s.powers)], ['Portales cruzados', fmtN(s.portals || 0)],
      ['Tiempo jugado', fmtTime(s.timeMs)], ['Misiones cumplidas', fmtN(s.missions)],
      ['Recortes ganados', fmtN(s.scrapsEarned)], ['Gorros', `${d.hats} de ${d.hatsTotal}`],
      ['Colores', `${d.skins || 0} de ${d.skinsTotal || 0}`],
      ['Logros', `${d.achievements} de ${d.achievementsTotal}`], ['Retos ganados / perdidos', `${d.duels.wins} / ${d.duels.losses}`],
    ];
    for (const [k, v] of rows) { const x = el('div', k.startsWith('  ') ? 'sub' : ''); x.append(el('dt', null, k.trim()), el('dd', null, v)); dl.append(x); }
    $('stNote').textContent = s.since ? `Los detalles se cuentan desde el ${new Date(s.since).toLocaleDateString(App.LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'Juega una partida para empezar a contar.';
    show('scrStats');
  }
  $('btnStats').addEventListener('click', () => openStats(() => $('btnAccount').click()));
  $('homeLevel').addEventListener('click', () => openStats(App.goHome));
  $('stBack').addEventListener('click', () => (stBack || App.goHome)());

  App.openShop = openShop;
  App.openSeason = openSeason;
})();
