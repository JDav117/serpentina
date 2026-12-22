/* SERPENTINA — perfil de jugador, amigos y retos entre amigos */
(() => {
  'use strict';
  const App = window.SerpApp;
  const { $, api, show, toast, flag, countryName, fmtN, untilText } = App;
  App.extraScreens(['scrProfile', 'scrFriends']);

  const auth = () => ({ playerId: App.me.playerId, key: App.me.key });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, onClick) => { const b = el('button', 'btn ' + cls, text); b.type = 'button'; b.addEventListener('click', onClick); return b; };
  // Botón que pide un segundo toque para confirmar
  function confirmBtn(cls, text, sure, action) {
    let armed = null;
    const b = btn(cls, text, async () => {
      if (!armed) { b.textContent = sure; armed = setTimeout(() => { armed = null; b.textContent = text; }, 3500); return; }
      clearTimeout(armed); armed = null; b.disabled = true;
      try { await action(); } finally { b.disabled = false; b.textContent = text; }
    });
    return b;
  }
  const dateText = (t) => (t ? new Date(t).toLocaleDateString(App.LOCALE, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const ROLE = { leader: 'Líder', coleader: 'Colíder', member: 'Miembro' };

  // ---------- Reto: crear y jugar ----------
  async function challenge(name) {
    try {
      const d = await api('/api/duel/create', { ...auth(), name });
      toast(`Reto a ${d.opponent}: ¡a jugar!`);
      App.startGame('duel', { duelId: d.id, opponent: d.opponent });
    } catch (err) { toast(err.message); }
  }
  function playDuel(d) { App.startGame('duel', { duelId: d.id, opponent: d.opponent }); }

  // ---------- Perfil ----------
  let pfBack = null;
  async function openProfile(name, back) {
    if (!App.me) return App.goHome();
    pfBack = back || App.goHome;
    $('pfMsg').textContent = '';
    let p;
    try { p = await api('/api/player', { ...auth(), name }); }
    catch (err) { toast(err.message); return; }
    if (window.Hats) Hats.preview($('pfHat'), p.hat || null, p.me ? App.headColor() : '#ffd400');
    $('pfFlag').textContent = (p.region === 'XX' ? '🌍' : `${flag(p.region)} ${countryName(p.region)}`) + (p.level ? ` · Nivel ${p.level}` : '');
    const md = $('pfMedals'); md.textContent = '';
    for (const m of p.medals || []) { const s = el('span', 'pf-medal', m.medal); s.title = `${m.name}: puesto ${m.rank}`; md.append(s); }
    $('pfName').textContent = p.name;
    const pc = $('pfClan'); pc.textContent = '';
    pc.classList.toggle('hidden', !p.clan);
    if (p.clan) {
      const b = el('button', 'link', `🛡️ ${p.clan.name} · ${ROLE[p.clan.role] || ''}`);
      b.type = 'button';
      b.addEventListener('click', () => App.openClan && App.openClan(p.clan.id, () => openProfile(name, back)));
      pc.append(b);
    }
    const dl = $('pfStats'); dl.textContent = '';
    const rows = [
      ['Récord competitivo', fmtN(p.best.comp)], ['Récord libre', fmtN(p.best.libre)],
      ['Mejor de la semana', fmtN(p.week)], ['Puesto mundial', p.rank ? '#' + fmtN(p.rank) : '—'],
      ['Partidas jugadas', fmtN(p.games)], ['Retos ganados / perdidos', `${p.duels.wins} / ${p.duels.losses}`],
      ['Juega desde', dateText(p.createdAt)],
    ];
    for (const [k, v] of rows) { const d = el('div'); d.append(el('dt', null, k), el('dd', null, v)); dl.append(d); }
    const ach = $('pfAch'); ach.textContent = '';
    const list = App.achievementsList().filter((a) => p.achievements.includes(a.id));
    if (!list.length) ach.textContent = 'Todavía ninguno.';
    for (const a of list) { const s = el('span', 'pf-ach-i', a.icon); s.title = a.name; s.setAttribute('aria-label', a.name); ach.append(s); }
    renderProfileActions(p, name, back);
    show('scrProfile');
  }
  function renderProfileActions(p, name, back) {
    const box = $('pfActions'); box.textContent = '';
    const act = async (path, body, okMsg) => {
      try { await api(path, { ...auth(), ...body }); if (okMsg) toast(okMsg); App.loadProfile(); openProfile(name, back); }
      catch (err) { $('pfMsg').textContent = err.message; }
    };
    if (p.me) { box.append(el('p', 'small', 'Este eres tú.')); return; }
    if (p.friend === 'none') box.append(btn('btn-yellow', '➕ Agregar amigo', () => act('/api/friends/add', { name: p.name }, 'Solicitud enviada')));
    if (p.friend === 'sent') {
      const w = btn('btn-white', 'Solicitud enviada', () => {}); w.disabled = true;
      box.append(w, btn('btn-white', 'Cancelar', () => act('/api/friends/remove', { name: p.name })));
    }
    if (p.friend === 'received') {
      box.append(btn('btn-green', 'Aceptar amistad', () => act('/api/friends/answer', { name: p.name, accept: true }, '¡Ahora son amigos!')),
        btn('btn-white', 'Rechazar', () => act('/api/friends/answer', { name: p.name, accept: false })));
    }
    if (p.friend === 'friends') {
      box.append(confirmBtn('btn-yellow', '⚔️ Retar', '¿Listo? Tienes 1 intento', () => challenge(p.name)),
        confirmBtn('btn-white', 'Quitar amigo', '¿Seguro?', () => act('/api/friends/remove', { name: p.name }, 'Amigo quitado')));
    }
  }
  $('pfBack').addEventListener('click', () => (pfBack || App.goHome)());
  App.openProfile = openProfile;

  // ---------- Amigos ----------
  let frData = null, frTab = 'list';
  async function openFriends(tab) {
    if (!App.me) return App.goHome();
    if (tab) frTab = tab;
    $('frMsg').textContent = '';
    try { frData = await api('/api/friends', auth()); }
    catch (err) { toast(err.message); return; }
    const toPlay = frData.duels.filter((d) => d.state === 'play').length;
    setCount('frCount', frData.friends.length, true);
    setCount('frDuelCount', toPlay);
    setCount('frReqCount', frData.incoming.length);
    renderFriends();
    show('scrFriends');
  }
  function setCount(id, n, neutral) {
    const b = $(id); b.textContent = n; b.classList.toggle('hidden', !n); b.classList.toggle('badge-soft', !!neutral);
  }
  for (const t of document.querySelectorAll('.fr-tab')) {
    t.addEventListener('click', () => { frTab = t.dataset.tab; renderFriends(); });
  }
  function renderFriends() {
    for (const t of document.querySelectorAll('.fr-tab')) {
      const on = t.dataset.tab === frTab; t.classList.toggle('active', on); t.setAttribute('aria-selected', String(on));
    }
    const body = $('frBody'); body.textContent = '';
    if (frTab === 'list') renderFriendList(body);
    if (frTab === 'duels') renderDuels(body);
    if (frTab === 'requests') renderRequests(body);
  }
  function personRow(o, rank) {
    const li = el('li', 'fr-row');
    if (rank != null) li.append(el('span', 'rank', String(rank)));
    const nm = el('span', 'nm');
    if (o.region && o.region !== 'XX') { const f = el('span', 'cc', flag(o.region)); f.title = countryName(o.region); nm.append(f); }
    const who = el('button', 'who', o.name); who.type = 'button';
    who.addEventListener('click', () => openProfile(o.name, () => openFriends()));
    nm.append(who);
    li.append(nm);
    return li;
  }
  function renderFriendList(body) {
    if (!frData.friends.length) {
      body.append(el('p', 'empty-msg', 'Aún no tienes amigos aquí. Escribe el nombre de un amigo arriba y toca Agregar.'));
      return;
    }
    body.append(el('p', 'small', 'Ranking entre amigos (récord competitivo). Toca ⚔️ para retar: los dos juegan el mismo mapa una vez.'));
    const all = [...frData.friends, { ...frData.me, week: App.profile ? App.profile.week.best : 0, self: true }]
      .sort((a, b) => b.best - a.best);
    const ol = el('ol', 'board fr-list');
    all.forEach((f, i) => {
      const li = personRow(f, i + 1);
      if (f.self) li.classList.add('me');
      const sc = el('span', 'fr-sc'); sc.append(el('b', null, fmtN(f.best)), el('small', null, `semana ${fmtN(f.week)}`));
      li.append(sc);
      if (!f.self) li.append(confirmBtn('btn-yellow btn-sm', '⚔️', '¿Ya?', () => challenge(f.name)));
      ol.append(li);
    });
    body.append(ol);
  }
  const DUEL_TXT = {
    play: (d) => (d.sentByMe ? 'Aún no juegas tu reto' : `${d.opponent} te retó. ¿Lo superas?`),
    playing: () => 'Empezaste pero no terminaste',
    waiting: (d) => `Esperando a ${d.opponent}`,
    win: () => '¡Ganaste!', lose: () => 'Perdiste', tie: () => 'Empate', expired: () => 'Venció sin jugarse',
  };
  function renderDuels(body) {
    if (!frData.duels.length) {
      body.append(el('p', 'empty-msg', 'No tienes retos. Ve a la pestaña Amigos y toca ⚔️ junto a un amigo.'));
      return;
    }
    const ul = el('ul', 'duel-list');
    for (const d of frData.duels) {
      const li = el('li', 'duel duel-' + d.state);
      const top = el('div', 'duel-top');
      top.append(el('b', null, `⚔️ vs ${d.opponent}`), el('span', 'duel-state', DUEL_TXT[d.state](d)));
      const sc = el('p', 'duel-sc');
      const mine = d.myScore == null ? '—' : fmtN(d.myScore);
      const theirs = d.theirScore == null ? (d.theirPlayed ? '¿?' : '—') : fmtN(d.theirScore);
      sc.textContent = `Tú ${mine} · ${d.opponent} ${theirs}`;
      li.append(top, sc);
      if (d.state === 'play') {
        li.append(el('p', 'small', `Vence en ${untilText(d.expiresInMs)}. Un solo intento.`));
        li.append(confirmBtn('btn-yellow', 'Jugar reto', '¿Listo? 1 intento', () => playDuel(d)));
      }
      ul.append(li);
    }
    body.append(ul);
  }
  function renderRequests(body) {
    if (!frData.incoming.length && !frData.outgoing.length) {
      body.append(el('p', 'empty-msg', 'No tienes solicitudes pendientes.'));
      return;
    }
    const answer = async (name, accept) => {
      try { await api('/api/friends/answer', { ...auth(), name, accept }); toast(accept ? '¡Ahora son amigos!' : 'Solicitud rechazada'); App.loadProfile(); openFriends(); }
      catch (err) { $('frMsg').textContent = err.message; }
    };
    if (frData.incoming.length) {
      body.append(el('p', 'acc-h', 'Te quieren agregar'));
      const ol = el('ol', 'board fr-list');
      for (const r of frData.incoming) {
        const li = personRow(r);
        li.append(el('span', 'fr-sc', fmtN(r.best)),
          btn('btn-green btn-sm', 'Aceptar', () => answer(r.name, true)), btn('btn-white btn-sm', 'No', () => answer(r.name, false)));
        ol.append(li);
      }
      body.append(ol);
    }
    if (frData.outgoing.length) {
      body.append(el('p', 'acc-h', 'Enviadas por ti'));
      const ol = el('ol', 'board fr-list');
      for (const r of frData.outgoing) {
        const li = personRow(r);
        li.append(btn('btn-white btn-sm', 'Cancelar', async () => {
          await api('/api/friends/remove', { ...auth(), name: r.name }).catch(() => {}); openFriends();
        }));
        ol.append(li);
      }
      body.append(ol);
    }
  }
  $('frForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('frName').value.trim();
    $('frMsg').textContent = '';
    try {
      const r = await api('/api/friends/add', { ...auth(), name });
      $('frName').value = '';
      toast(r.status === 'friends' ? `¡${r.name} y tú ya son amigos!` : `Solicitud enviada a ${r.name}`);
      openFriends(r.status === 'friends' ? 'list' : 'requests');
    } catch (err) { $('frMsg').textContent = err.message; }
  });
  $('btnFriends').addEventListener('click', () => {
    const b = (App.profile && App.profile.badges) || {};
    openFriends(b.duels ? 'duels' : b.friends ? 'requests' : 'list');
  });
  App.openFriends = openFriends;
})();
