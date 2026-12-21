/* SERPENTINA — clanes */
(() => {
  'use strict';
  const App = window.SerpApp;
  const { $, api, show, toast, flag, countryName, fmtN, untilText } = App;
  App.extraScreens(['scrClan', 'scrClanView', 'scrClanEdit', 'scrClanRank']);

  const SHAPES = ['circle', 'shield', 'hex', 'diamond'];
  const SHAPE_NAMES = ['Círculo', 'Escudo', 'Hexágono', 'Rombo'];
  const COLORS = ['#ffd400', '#ff5fa2', '#2d5bff', '#18c96b', '#ff8a00', '#8b5cf6', '#ff4b2b', '#14b8a6'];
  const ICONS = ['🐍', '🔥', '⚡', '👑', '🌵', '🍕', '⭐', '🎯', '🍀', '🌙', '🐸', '🚀'];
  const TYPE = { open: '🚪 Abierto', request: '✋ Con solicitud', closed: '🔒 Cerrado' };
  const ROLE = { leader: '👑 Líder', coleader: '⭐ Colíder', member: 'Miembro' };
  const MAX = 50;

  const auth = () => ({ playerId: App.me.playerId, key: App.me.key });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, onClick) => { const b = el('button', 'btn ' + cls, text); b.type = 'button'; b.addEventListener('click', onClick); return b; };
  function confirmBtn(cls, text, sure, action) {
    let armed = null;
    const b = btn(cls, text, async () => {
      if (!armed) { b.textContent = sure; armed = setTimeout(() => { armed = null; b.textContent = text; }, 3500); return; }
      clearTimeout(armed); armed = null; b.disabled = true;
      try { await action(); } finally { b.disabled = false; b.textContent = text; }
    });
    return b;
  }
  function emblem(e, big) {
    const em = e || { shape: 0, color: 0, icon: 0 };
    const d = el('span', `emblem shape-${SHAPES[em.shape] || 'circle'}${big ? ' emblem-big' : ''}`, ICONS[em.icon] || ICONS[0]);
    d.style.setProperty('--ec', COLORS[em.color] || COLORS[0]);
    d.setAttribute('aria-hidden', 'true');
    return d;
  }
  const regionText = (cc) => (cc && cc !== 'XX' ? `${flag(cc)} ${countryName(cc)}` : '🌍 Mundo');

  // ---------- Tarjeta de un clan (lista) ----------
  function clanCard(c, onOpen, requested) {
    const li = el('li', 'clan-card');
    const b = el('button', 'clan-card-btn'); b.type = 'button';
    const info = el('span', 'clan-info');
    info.append(el('b', null, c.name),
      el('small', null, `${regionText(c.region)} · 👥 ${c.members}/${MAX} · ${TYPE[c.type] || ''}${c.minScore ? ' · mín. ' + fmtN(c.minScore) : ''}`));
    const pts = el('span', 'clan-pts'); pts.append(el('b', null, fmtN(c.points || 0)), el('small', null, 'pts semana'));
    b.append(emblem(c.emblem), info, pts);
    b.addEventListener('click', () => onOpen(c.id));
    li.append(b);
    if (requested) li.append(el('span', 'tag tag-yellow clan-req', 'Solicitud enviada'));
    return li;
  }

  // ---------- Cabecera y miembros ----------
  function clanHeader(c) {
    const box = el('div', 'clan-head');
    const txt = el('div', 'clan-head-txt');
    txt.append(el('h2', 'sheet-title clan-name', c.name), el('p', 'small', `${regionText(c.region)} · ${TYPE[c.type]}${c.minScore ? ' · récord mínimo ' + fmtN(c.minScore) : ''}`));
    if (c.desc) txt.append(el('p', 'clan-desc', '“' + c.desc + '”'));
    box.append(emblem(c.emblem, true), txt);
    const stats = el('div', 'clan-stats');
    stats.append(el('span', 'tag', `👥 ${c.members}/${MAX}`), el('span', 'tag tag-yellow', `⭐ ${fmtN(c.points)} pts esta semana`),
      el('span', 'tag', c.rank ? `🏆 Puesto ${c.rank} de ${c.ranked}` : '🏆 Sin puesto aún'));
    const wrap = el('div'); wrap.append(box, stats);
    return wrap;
  }
  function membersList(c, back, canAct) {
    const ol = el('ol', 'board clan-members');
    c.list.forEach((m, i) => {
      const li = el('li', 'fr-row' + (App.me && m.name === App.me.name ? ' me' : ''));
      li.append(el('span', 'rank', String(i + 1)));
      const nm = el('span', 'nm');
      if (m.region && m.region !== 'XX') nm.append(el('span', 'cc', flag(m.region)));
      const who = el('button', 'who', m.name); who.type = 'button';
      who.addEventListener('click', () => App.openProfile(m.name, back));
      nm.append(who);
      if (m.role !== 'member') {
        const tg = el('span', 'role-tag role-' + m.role, m.role === 'leader' ? '👑' : '⭐');
        tg.append(el('span', 'role-word', m.role === 'leader' ? ' Líder' : ' Colíder'));
        tg.title = m.role === 'leader' ? 'Líder' : 'Colíder';
        nm.append(tg);
      }
      const sc = el('span', 'fr-sc'); sc.append(el('b', null, fmtN(m.week)), el('small', null, `récord ${fmtN(m.best)}`));
      li.append(nm, sc);
      const acts = canAct ? canAct(m) : [];
      if (acts.length) {
        const more = btn('btn-white btn-sm', '⋯', () => { box.classList.toggle('hidden'); });
        more.setAttribute('aria-label', 'Opciones para ' + m.name);
        li.append(more);
        const box = el('div', 'member-acts hidden');
        box.append(...acts);
        ol.append(li, box);
      } else ol.append(li);
    });
    return ol;
  }

  // ---------- Mi clan ----------
  async function openMyClan() {
    if (!App.me) return App.goHome();
    $('clMsg').textContent = '';
    let d;
    try { d = await api('/api/clan/mine', auth()); }
    catch (err) { toast(err.message); return; }
    const body = $('clBody'); body.textContent = '';
    if (d.clan) renderMine(body, d.clan);
    else renderNoClan(body, d);
    show('scrClan');
  }
  const act = async (path, data, okMsg, then) => {
    try { const r = await api(path, { ...auth(), ...data }); if (okMsg) toast(okMsg); App.loadProfile(); (then || openMyClan)(r); }
    catch (err) { $('clMsg').textContent = err.message; }
  };

  function renderMine(body, c) {
    $('clTitle').textContent = 'Mi clan';
    body.append(clanHeader(c));
    const role = c.myRole;
    if (c.requests && c.requests.length) {
      body.append(el('p', 'acc-h', `✋ Quieren entrar (${c.requests.length})`));
      const ol = el('ol', 'board fr-list');
      for (const r of c.requests) {
        const li = el('li', 'fr-row');
        const nm = el('span', 'nm');
        if (r.region && r.region !== 'XX') nm.append(el('span', 'cc', flag(r.region)));
        const who = el('button', 'who', r.name); who.type = 'button';
        who.addEventListener('click', () => App.openProfile(r.name, openMyClan));
        nm.append(who);
        li.append(nm, el('span', 'fr-sc', fmtN(r.best)),
          btn('btn-green btn-sm', 'Aceptar', () => act('/api/clan/answer', { name: r.name, accept: true }, `${r.name} entró al clan`)),
          btn('btn-white btn-sm', 'No', () => act('/api/clan/answer', { name: r.name, accept: false })));
        ol.append(li);
      }
      body.append(ol);
    }
    body.append(el('p', 'acc-h', 'Miembros (puntos de esta semana)'));
    const canAct = (m) => {
      if (m.name === App.me.name) return [];
      const out = [btn('btn-white btn-sm', '👤 Ver perfil', () => App.openProfile(m.name, openMyClan))];
      if (role === 'leader') {
        if (m.role === 'member') out.push(btn('btn-white btn-sm', '⭐ Hacer colíder', () => act('/api/clan/role', { name: m.name, role: 'coleader' }, `${m.name} ahora es colíder`)));
        if (m.role === 'coleader') out.push(btn('btn-white btn-sm', 'Quitar colíder', () => act('/api/clan/role', { name: m.name, role: 'member' })));
        out.push(confirmBtn('btn-white btn-sm', '👑 Pasar liderazgo', '¿Seguro? Dejas de ser líder', () => act('/api/clan/role', { name: m.name, role: 'leader' }, `${m.name} es el nuevo líder`)));
      }
      if (role === 'leader' || (role === 'coleader' && m.role === 'member')) {
        out.push(confirmBtn('btn-red btn-sm', 'Expulsar', '¿Seguro?', () => act('/api/clan/kick', { name: m.name }, `${m.name} salió del clan`)));
      }
      return out;
    };
    body.append(membersList(c, openMyClan, canAct));
    const row = el('div', 'row');
    if (role === 'leader') row.append(btn('btn-white', '✏️ Editar clan', () => openEdit(c)));
    row.append(btn('btn-white', '🏆 Ranking de clanes', () => openClanRank(openMyClan)));
    body.append(row);
    const others = c.list.length - 1;
    const leaveWarn = role === 'leader' && others > 0 ? 'Otro miembro será líder. ¿Seguro?' : others === 0 ? 'El clan se borrará. ¿Seguro?' : '¿Seguro?';
    body.append(confirmBtn('btn-red', '🚪 Salir del clan', leaveWarn, () => act('/api/clan/leave', {}, 'Saliste del clan')));
  }

  function renderNoClan(body, d) {
    $('clTitle').textContent = 'Clanes';
    body.append(el('p', 'small', 'En un clan juegan hasta 50 personas. Los puntos del clan son la suma de la mejor partida competitiva de la semana de cada miembro. Cada lunes empieza una semana nueva.'));
    const row = el('div', 'row');
    row.append(btn('btn-yellow', '➕ Crear clan', () => openEdit(null)), btn('btn-white', '🏆 Ranking de clanes', () => openClanRank(openMyClan)));
    body.append(row);
    const form = el('form', 'inline-form');
    const inp = el('input'); inp.maxLength = 20; inp.placeholder = 'Buscar clan por nombre'; inp.required = true;
    const go = el('button', 'btn btn-white', 'Buscar'); go.type = 'submit';
    form.append(inp, go);
    const results = el('ul', 'clan-list');
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); results.textContent = '';
      try {
        const r = await api('/api/clan/search', { ...auth(), q: inp.value });
        if (!r.clans.length) results.append(el('li', 'empty-msg', 'No hay clanes con ese nombre.'));
        for (const c of r.clans) results.append(clanCard(c, (id) => openClan(id, openMyClan), d.requestedIds.includes(c.id)));
      } catch (err) { $('clMsg').textContent = err.message; }
    });
    body.append(form, results);
    body.append(el('p', 'acc-h', 'Clanes sugeridos'));
    const ul = el('ul', 'clan-list');
    if (!d.suggestions.length) ul.append(el('li', 'empty-msg', 'Todavía no hay clanes. ¡Crea el primero!'));
    for (const c of d.suggestions) ul.append(clanCard(c, (id) => openClan(id, openMyClan), d.requestedIds.includes(c.id)));
    body.append(ul);
  }

  // ---------- Ver otro clan ----------
  let cvBack = null;
  async function openClan(id, back) {
    if (!App.me) return App.goHome();
    cvBack = back || openMyClan;
    $('cvMsg').textContent = '';
    let d;
    try { d = await api('/api/clan/view', { ...auth(), id }); }
    catch (err) { toast(err.message); return; }
    const c = d.clan;
    if (c.myRole) return openMyClan();
    const body = $('cvBody'); body.textContent = '';
    body.append(clanHeader(c));
    const join = el('div', 'row');
    const mine = App.profile && App.profile.clan;
    if (c.requested) {
      join.append(btn('btn-white', 'Cancelar solicitud', async () => {
        await api('/api/clan/cancel-request', { ...auth(), id: c.id }).catch(() => {}); openClan(id, back);
      }));
    } else if (c.canJoin) {
      join.append(btn('btn-yellow btn-big', c.type === 'request' ? '✋ Pedir entrar' : '🚪 Unirme', async () => {
        try {
          const r = await api('/api/clan/join', { ...auth(), id: c.id });
          App.loadProfile();
          if (r.joined) { toast(`¡Entraste a ${c.name}!`); openMyClan(); }
          else { toast('Solicitud enviada. El líder la revisará.'); openClan(id, back); }
        } catch (err) { $('cvMsg').textContent = err.message; }
      }));
    } else {
      const why = mine ? 'Ya estás en un clan. Sal primero para entrar a otro.'
        : c.type === 'closed' ? 'Este clan está cerrado.'
        : c.members >= MAX ? 'Este clan está lleno.'
        : `Necesitas un récord competitivo de ${fmtN(c.minScore)} para entrar.`;
      join.append(el('p', 'small', why));
    }
    body.append(join, el('p', 'acc-h', 'Miembros (puntos de esta semana)'), membersList(c, () => openClan(id, back)));
    show('scrClanView');
  }
  $('cvBack').addEventListener('click', () => (cvBack || openMyClan)());

  // ---------- Crear / editar ----------
  let ceState = null, ceEditing = null;
  function pickRow(box, n, render, key) {
    box.textContent = '';
    for (let i = 0; i < n; i++) {
      const b = el('button', 'chip pick'); b.type = 'button';
      render(b, i);
      b.addEventListener('click', () => { ceState.emblem[key] = i; refreshPicker(); });
      box.append(b);
    }
  }
  function refreshPicker() {
    const prev = $('cePreview'); prev.replaceWith(Object.assign(emblem(ceState.emblem, true), { id: 'cePreview' }));
    const mark = (box, v) => [...box.children].forEach((b, i) => { b.classList.toggle('active', i === v); b.setAttribute('aria-pressed', String(i === v)); });
    mark($('ceShapes'), ceState.emblem.shape); mark($('ceColors'), ceState.emblem.color); mark($('ceIcons'), ceState.emblem.icon);
    for (const b of $('ceTypes').children) { const on = b.dataset.v === ceState.type; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); }
  }
  pickRow($('ceShapes'), SHAPES.length, (b, i) => { b.append(emblem({ shape: i, color: 7, icon: 0 })); b.setAttribute('aria-label', SHAPE_NAMES[i]); }, 'shape');
  pickRow($('ceColors'), COLORS.length, (b, i) => { const sw = el('span', 'swatch'); sw.style.setProperty('--ec', COLORS[i]); b.append(sw); b.setAttribute('aria-label', 'Color ' + (i + 1)); }, 'color');
  pickRow($('ceIcons'), ICONS.length, (b, i) => { b.textContent = ICONS[i]; }, 'icon');
  for (const b of $('ceTypes').children) b.addEventListener('click', () => { ceState.type = b.dataset.v; refreshPicker(); });

  function openEdit(c) {
    ceEditing = c;
    ceState = { emblem: c ? { ...c.emblem } : { shape: 1, color: Math.floor(Math.random() * COLORS.length), icon: 0 }, type: c ? c.type : 'open' };
    $('ceTitle').textContent = c ? 'Editar clan' : 'Crear clan';
    $('ceSave').textContent = c ? 'Guardar cambios' : 'Crear clan';
    $('ceNameLbl').classList.toggle('hidden', !!c);
    $('ceName').value = ''; $('ceDesc').value = c ? c.desc || '' : '';
    $('ceMin').value = String(c ? c.minScore || 0 : 0);
    $('ceMsg').textContent = '';
    refreshPicker();
    show('scrClanEdit');
    if (!c) setTimeout(() => $('ceName').focus(), 50);
  }
  $('ceForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('ceMsg').textContent = '';
    const data = { emblem: ceState.emblem, type: ceState.type, desc: $('ceDesc').value, minScore: Number($('ceMin').value) };
    try {
      if (ceEditing) await api('/api/clan/edit', { ...auth(), ...data });
      else { await api('/api/clan/create', { ...auth(), ...data, name: $('ceName').value }); toast('¡Clan creado! Eres el líder.'); }
      App.loadProfile(); openMyClan();
    } catch (err) { $('ceMsg').textContent = err.message; }
  });
  $('ceBack').addEventListener('click', openMyClan);

  // ---------- Ranking de clanes ----------
  let crBack = null;
  async function openClanRank(back) {
    crBack = back || openMyClan;
    const ol = $('crList'); ol.textContent = '';
    ol.append(el('li', 'empty', 'Cargando…'));
    $('crMe').textContent = ''; $('crNote').textContent = '';
    show('scrClanRank');
    try {
      const d = await api('/api/clan/ranking', auth());
      $('crNote').textContent = `Suma de la mejor partida competitiva de la semana de cada miembro. Se reinicia el lunes (en ${untilText(d.nextInMs)}).`;
      ol.textContent = '';
      if (!d.top.length) ol.append(el('li', 'empty', 'Ningún clan tiene puntos esta semana todavía.'));
      d.top.forEach((c, i) => {
        const li = el('li', c.id === d.myId ? 'me' : '');
        li.append(el('span', 'rank', String(i + 1)));
        const nm = el('span', 'nm');
        nm.append(emblem(c.emblem));
        const who = el('button', 'who', c.name); who.type = 'button';
        who.addEventListener('click', () => openClan(c.id, () => openClanRank(back)));
        nm.append(who);
        if (c.region && c.region !== 'XX') nm.append(el('span', 'cc', flag(c.region)));
        li.append(nm, el('b', 'sc', fmtN(c.points)));
        ol.append(li);
      });
      if (d.mine) $('crMe').textContent = d.mine.rank ? `Tu clan: puesto ${d.mine.rank} de ${d.mine.ranked} (${fmtN(d.mine.points)} pts)` : 'Tu clan aún no tiene puntos esta semana.';
    } catch (err) { ol.textContent = ''; ol.append(el('li', 'empty', err.message)); }
  }
  $('crBack').addEventListener('click', () => (crBack || openMyClan)());

  $('btnClan').addEventListener('click', openMyClan);
  App.openClan = openClan;
})();
