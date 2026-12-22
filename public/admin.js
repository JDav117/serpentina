/* SERPENTINA — panel de administración (la sesión vive en una cookie que JavaScript no puede leer) */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fmtN = (n) => Number(n || 0).toLocaleString('es-CO');
  const when = (t) => (t ? new Date(t).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : '—');
  const flag = (cc) => (/^[A-Z]{2}$/.test(cc || '') && cc !== 'XX'
    ? String.fromCodePoint(...[...cc].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65)) + ' ' + cc : '🌍');
  const MODES = { comp: '🏆 Competitivo', libre: '🎈 Libre', daily: '📅 Reto del día', duel: '⚔️ Reto amigo' };

  let toastT = null;
  function toast(m) { const t = $('toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2600); }

  async function api(path, body) {
    const r = await fetch('/api/admin/' + path, { method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    let data = {}; try { data = await r.json(); } catch {}
    if (r.status === 401 && path !== 'login') { showLogin('Tu sesión venció. Entra de nuevo.'); throw new Error('sesión'); }
    if (!r.ok) throw new Error(data.error || 'Error del servidor');
    return data;
  }
  function only(id) { for (const s of ['adLogin', 'adOff', 'adPanel']) $(s).classList.toggle('hidden', s !== id); }
  function showLogin(msg) { only('adLogin'); $('adMsg').textContent = msg || ''; $('adPass').value = ''; $('adCode').value = ''; setTimeout(() => $('adPass').focus(), 50); }

  async function boot() {
    let st;
    try { st = await api('status'); } catch (e) { only('adOff'); $('adOffMsg').textContent = e.message; return; }
    if (!st.enabled) { only('adOff'); return; }
    if (st.logged) openPanel(); else showLogin(st.locked ? `Panel bloqueado. Espera ${Math.ceil(st.lockedForMs / 60000)} min.` : '');
  }
  $('adCode').addEventListener('input', () => { $('adCode').value = $('adCode').value.replace(/\D/g, '').slice(0, 6); });
  $('adForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('adBtn').disabled = true; $('adMsg').textContent = '';
    try { await api('login', { password: $('adPass').value, code: $('adCode').value }); $('adPass').value = ''; openPanel(); }
    catch (err) { $('adMsg').textContent = err.message; $('adCode').value = ''; }
    $('adBtn').disabled = false;
  });
  $('adLogout').addEventListener('click', async () => { await api('logout').catch(() => {}); showLogin('Sesión cerrada.'); });
  $('adLogoutAll').addEventListener('click', async () => {
    const r = await api('logout-all').catch(() => null);
    showLogin(r ? `Se cerraron ${r.closed} sesiones en todos los equipos.` : '');
  });

  // ---------- Pestañas ----------
  let tab = 'stats';
  for (const t of document.querySelectorAll('.ad-tab')) t.addEventListener('click', () => { tab = t.dataset.tab; render(); });
  function render() {
    for (const t of document.querySelectorAll('.ad-tab')) t.classList.toggle('active', t.dataset.tab === tab);
    for (const [k, id] of Object.entries({ stats: 'tabStats', players: 'tabPlayers', clans: 'tabClans', audit: 'tabAudit' })) $(id).classList.toggle('hidden', k !== tab);
    $('adPanelMsg').textContent = '';
    ({ stats: loadStats, players: () => loadPlayers($('adPQ').value), clans: () => loadClans($('adCQ').value), audit: loadAudit })[tab]();
  }
  function openPanel() { only('adPanel'); render(); }

  // ---------- Resumen ----------
  function card(label, value, sub) {
    const c = el('div', 'ad-card');
    c.append(el('b', null, value), el('span', null, label));
    if (sub) c.append(el('small', null, sub));
    return c;
  }
  function table(t, head, rows) {
    t.textContent = '';
    const tr = el('tr'); for (const h of head) tr.append(el('th', null, h)); t.append(tr);
    for (const r of rows) { const x = el('tr'); for (const v of r) x.append(el('td', null, v)); t.append(x); }
  }
  async function loadStats() {
    let s; try { s = await api('stats'); } catch { return; }
    const c = $('adCards'); c.textContent = '';
    c.append(
      card('jugadores', fmtN(s.players.total), `+${fmtN(s.players.new24h)} hoy · +${fmtN(s.players.new7d)} en 7 días`),
      card('partidas', fmtN(s.games.total), `${fmtN(s.games.last24h.n)} hoy · ${fmtN(s.games.last7d.n)} en 7 días`),
      card('jugaron hoy', fmtN(s.games.last24h.players), `${fmtN(s.games.last7d.players)} en 7 días`),
      card('reto de hoy', fmtN(s.dailyToday), 'jugadores'),
      card('clanes', fmtN(s.clans)),
      card('promedio competitivo', fmtN(s.games.compAvg), 'puntos por partida'),
      card('con código secreto', fmtN(s.players.withRecovery), `de ${fmtN(s.players.total)}`),
      card('partidas abiertas', fmtN(s.live.openGames), `servidor: ${fmtN(s.live.uptimeMin)} min encendido · ${s.live.memoryMb} MB`),
    );
    drawChart(s.games.perDay);
    table($('adModes'), ['Modo', 'Partidas'], Object.entries(s.games.byMode).sort((a, b) => b[1] - a[1]).map(([m, n]) => [MODES[m] || m, fmtN(n)]));
    table($('adCountries'), ['País', 'Jugadores'], s.countries.map((x) => [flag(x.region), fmtN(x.players)]));
    $('adNote').textContent = `Datos en: ${s.live.store}. ${s.note || ''}`;
  }
  // Barras de una sola serie: un color, barras delgadas, valor al pasar el mouse y en la tabla
  function drawChart(perDay) {
    const days = [];
    const today = new Date(Date.now() - 5 * 3600000);
    for (let i = 13; i >= 0; i--) days.push(new Date(today.getTime() - i * 86400000).toISOString().slice(0, 10));
    const map = new Map(perDay.map((d) => [d.day, d]));
    const rows = days.map((d) => map.get(d) || { day: d, games: 0, players: 0 });
    const max = Math.max(1, ...rows.map((r) => r.games));
    const box = $('adChart'); box.textContent = '';
    const plot = el('div', 'ad-plot');
    for (const r of rows) {
      const col = el('div', 'ad-col');
      const bar = el('div', 'ad-bar');
      bar.style.height = Math.max(r.games ? 3 : 0, Math.round((r.games / max) * 100)) + '%';
      const label = `${r.day.slice(8)}/${r.day.slice(5, 7)}: ${fmtN(r.games)} partidas, ${fmtN(r.players)} jugadores`;
      col.title = label; col.setAttribute('aria-label', label); col.tabIndex = 0;
      const tip = el('span', 'ad-tip', label);
      col.append(bar, tip);
      plot.append(col);
    }
    const axis = el('div', 'ad-axis');
    rows.forEach((r, i) => axis.append(el('span', null, i % 2 === 1 ? '' : `${r.day.slice(8)}/${r.day.slice(5, 7)}`)));
    const top = el('div', 'ad-max', `máx. ${fmtN(max)}`);
    box.append(top, plot, axis);
    table($('adDayTable'), ['Día', 'Partidas', 'Jugadores'], rows.slice().reverse().map((r) => [r.day, fmtN(r.games), fmtN(r.players)]));
  }

  // ---------- Jugadores ----------
  function actionBtn(text, cls, run) { const b = el('button', 'btn btn-sm ' + cls, text); b.type = 'button'; b.addEventListener('click', run); return b; }
  async function playerAction(p, action, extra, okMsg) {
    try { await api('player/' + action, { id: p.id, ...extra }); toast(okMsg); loadPlayers($('adPQ').value); }
    catch (err) { if (err.message !== 'sesión') $('adPanelMsg').textContent = err.message; }
  }
  async function loadPlayers(q) {
    let d; try { d = await api('players', { q }); } catch { return; }
    const t = $('adPlayers'); t.textContent = '';
    const h = el('tr'); for (const x of ['Jugador', 'País', 'Nivel', 'Competitivo', 'Libre', 'Partidas', 'Equipos', 'Desde', 'Acciones']) h.append(el('th', null, x)); t.append(h);
    if (!d.players.length) { const r = el('tr'); const td = el('td', null, 'No hay jugadores con ese nombre.'); td.colSpan = 9; r.append(td); t.append(r); }
    for (const p of d.players) {
      const r = el('tr');
      const acts = el('td', 'ad-acts');
      acts.append(
        actionBtn('Renombrar', 'btn-white', () => {
          const name = prompt(`Nuevo nombre para ${p.name}:`, p.name);
          if (name && name !== p.name) playerAction(p, 'rename', { name }, 'Nombre cambiado');
        }),
        actionBtn('✂️', 'btn-white', () => {
          const n = prompt(`Recortes para ${p.name} (tiene ${p.scraps}). Usa negativo para quitar:`, '100');
          if (n) playerAction(p, 'scraps', { amount: Number(n) }, 'Recortes actualizados');
        }),
        actionBtn('Récords 0', 'btn-white', () => { if (confirm(`¿Poner en 0 los récords de ${p.name}? (por trampa)`)) playerAction(p, 'reset', {}, 'Récords en 0'); }),
        actionBtn('Sesiones', 'btn-white', () => { if (confirm(`¿Cerrar la sesión de ${p.name} en todos sus equipos?`)) playerAction(p, 'logout', {}, 'Sesiones cerradas'); }),
        actionBtn('Borrar', 'btn-red', () => {
          const c = prompt(`Para BORRAR la cuenta escribe el nombre exacto: ${p.name}`);
          if (c) playerAction(p, 'delete', { confirm: c }, 'Cuenta borrada');
        }),
      );
      for (const v of [p.name + (p.clanRole ? ' 🛡️' : ''), flag(p.region), `${p.level} · ✂️${fmtN(p.scraps)}`, fmtN(p.comp), fmtN(p.libre), fmtN(p.games),
        `${p.devices}${p.hasRecovery ? ' · 🔑' : ''}`, p.createdAt ? new Date(p.createdAt).toLocaleDateString('es-CO') : '—']) r.append(el('td', null, v));
      r.append(acts); t.append(r);
    }
  }
  $('adPSearch').addEventListener('submit', (e) => { e.preventDefault(); loadPlayers($('adPQ').value); });

  // ---------- Clanes ----------
  async function loadClans(q) {
    let d; try { d = await api('clans', { q }); } catch { return; }
    const t = $('adClans'); t.textContent = '';
    const h = el('tr'); for (const x of ['Clan', 'País', 'Miembros', 'Tipo', 'Creado', 'Acciones']) h.append(el('th', null, x)); t.append(h);
    const act = async (c, action, extra, msg) => {
      try { await api('clan/' + action, { id: c.id, ...extra }); toast(msg); loadClans($('adCQ').value); }
      catch (err) { if (err.message !== 'sesión') $('adPanelMsg').textContent = err.message; }
    };
    if (!d.clans.length) { const r = el('tr'); const td = el('td', null, 'No hay clanes.'); td.colSpan = 6; r.append(td); t.append(r); }
    for (const c of d.clans) {
      const r = el('tr');
      for (const v of [c.name, flag(c.region), String(c.members), { open: 'Abierto', request: 'Con solicitud', closed: 'Cerrado' }[c.type], when(c.createdAt)]) r.append(el('td', null, v));
      const acts = el('td', 'ad-acts');
      acts.append(
        actionBtn('Renombrar', 'btn-white', () => { const n = prompt(`Nuevo nombre para el clan ${c.name}:`, c.name); if (n && n !== c.name) act(c, 'rename', { name: n }, 'Clan renombrado'); }),
        actionBtn('Borrar descripción', 'btn-white', () => act(c, 'clear-desc', {}, 'Descripción borrada')),
        actionBtn('Disolver', 'btn-red', () => { if (confirm(`¿Disolver el clan ${c.name}? Todos sus miembros quedan sin clan.`)) act(c, 'delete', {}, 'Clan disuelto'); }),
      );
      r.append(acts); t.append(r);
    }
  }
  $('adCSearch').addEventListener('submit', (e) => { e.preventDefault(); loadClans($('adCQ').value); });

  // ---------- Registro ----------
  const ACTION = { login_ok: '✅ Entró', login_fallido: '❌ Intento fallido', login_bloqueado: '⛔ Intento con panel bloqueado',
    bloqueo_15_min: '⛔ Bloqueo 15 min', logout: 'Salió', logout_todos: 'Cerró en todos lados' };
  async function loadAudit() {
    let d; try { d = await api('audit'); } catch { return; }
    const t = $('adAudit'); t.textContent = '';
    const h = el('tr'); for (const x of ['Fecha', 'Qué pasó', 'Detalle', 'IP']) h.append(el('th', null, x)); t.append(h);
    for (const e of d.entries) {
      const r = el('tr', e.ok ? '' : 'ad-bad');
      for (const v of [when(e.at), ACTION[e.action] || e.action.replace(/_/g, ' '), e.detail || '', e.ip]) r.append(el('td', null, v));
      t.append(r);
    }
  }

  boot();
})();
