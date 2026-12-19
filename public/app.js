/* Jubilee front end: a small hash-routed single-page app talking to /api. */
(() => {
'use strict';

/* ================= helpers ================= */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const gbp = n => '£' + Math.round(Number(n) || 0).toLocaleString('en-GB');
const feeOn = paid => Math.round(paid * .1), earns = b => ['confirmed', 'completed'].includes(b.status); // Jubilee's 10%, same sum as server/payments.js
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const parse = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const longDate = s => parse(s).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const midDate = s => parse(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const shortDate = s => parse(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const todayIso = () => iso(new Date());
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' hr ago' : Math.round(m / 1440) + ' days ago'; };
const clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const first = n => String(n || '').split(/[ &]/)[0];
let STYLES = [];
const styleName = k => (STYLES.find(x => x.key === k) || { name: k }).name;
let OCC = ['Wedding', 'Engagement', 'Thanksgiving', 'Child Dedication', 'Graduation']; // replaced by the server's full list at start-up
const AREAS = ['Jewellery Quarter', 'Edgbaston', 'Moseley', 'Digbeth', 'Harborne', 'Sutton Coldfield', 'Erdington', 'Kings Heath', 'Handsworth', 'Selly Oak', 'City Centre', 'Solihull'];
const STATUS = { pending: 'Awaiting reply', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled', completed: 'Completed' };
const tag = s => `<span class="tag t-${s}">${STATUS[s] || esc(s)}</span>`;

async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'), credentials: 'same-origin',
    headers: opts.body ? { 'Content-Type': 'application/json' } : {}, body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  let data = {}; try { data = await res.json(); } catch (e) { }
  if (!res.ok) { const err = new Error(data.error || 'Something went wrong. Please try again.'); err.status = res.status; throw err; }
  return data;
}

/* ================= pictures ================= */
const I = {
  pin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 22s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  bell: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z"/></svg>',
  heartO: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z"/></svg>',
  moon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z"/></svg>',
  sun: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/></svg>'
};
function scene(hue, k, w = 320, h = 220) {
  const a = hue, b = (hue + 340) % 360, id = 'g' + Math.random().toString(36).slice(2, 8), night = k % 5 === 4;
  const sky = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${a} 70% ${night ? 30 : 78}%)"/><stop offset="1" stop-color="hsl(${b} 55% ${night ? 12 : 42}%)"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#${id})"/>`;
  const dk = `hsl(${b} 35% 12%)`, lt = `hsl(${a} 85% 88%)`;
  const S = [
    `<circle cx="${w * .5}" cy="${h * .55}" r="${h * .24}" fill="${lt}" opacity=".85"/><path d="M0 ${h * .74}C${w * .3} ${h * .66} ${w * .6} ${h * .8} ${w} ${h * .7}V${h}H0Z" fill="${dk}" opacity=".7"/><g fill="${dk}"><circle cx="${w * .45}" cy="${h * .46}" r="${h * .055}"/><path d="M${w * .41} ${h * .52}h${w * .08}l${w * .03} ${h * .3}h-${w * .14}z"/><circle cx="${w * .555}" cy="${h * .44}" r="${h * .05}"/><path d="M${w * .52} ${h * .5}h${w * .07}l${w * .06} ${h * .33}h-${w * .17}z"/></g>`,
    `<circle cx="${w * .42}" cy="${h * .52}" r="${h * .2}" fill="none" stroke="${lt}" stroke-width="${h * .05}"/><circle cx="${w * .58}" cy="${h * .52}" r="${h * .2}" fill="none" stroke="hsl(${a} 80% 62%)" stroke-width="${h * .05}"/><circle cx="${w * .58}" cy="${h * .31}" r="${h * .04}" fill="#fff"/><circle cx="${w * .8}" cy="${h * .2}" r="3" fill="#fff" opacity=".7"/><circle cx="${w * .2}" cy="${h * .3}" r="2" fill="#fff" opacity=".7"/>`,
    `<path d="M${w * .28} ${h}V${h * .45}a${w * .22} ${w * .22} 0 0 1 ${w * .44} 0V${h}z" fill="${dk}" opacity=".75"/><path d="M${w * .36} ${h}V${h * .5}a${w * .14} ${w * .14} 0 0 1 ${w * .28} 0V${h}z" fill="${lt}" opacity=".9"/><g fill="${dk}"><circle cx="${w * .46}" cy="${h * .66}" r="${h * .04}"/><path d="M${w * .43} ${h * .7}h${w * .06}l${w * .02} ${h * .3}h-${w * .1}z"/><circle cx="${w * .54}" cy="${h * .65}" r="${h * .04}"/><path d="M${w * .51} ${h * .69}h${w * .05}l${w * .06} ${h * .31}h-${w * .16}z"/></g>`,
    `${[[.42, .38], [.55, .33], [.5, .48], [.37, .52], [.63, .47], [.47, .25]].map(([x, y], i) => `<circle cx="${w * x}" cy="${h * y}" r="${h * .11}" fill="hsl(${a + i * 14} 70% ${70 - i * 4}%)"/><circle cx="${w * x}" cy="${h * y}" r="${h * .04}" fill="hsl(${a} 60% 40%)"/>`).join('')}<path d="M${w * .45} ${h * .6}l${w * .05} ${h * .4}l${w * .05}-${h * .4}z" fill="${dk}"/>`,
    `<g fill="${dk}"><rect x="0" y="${h * .35}" width="${w * .16}" height="${h * .4}"/><rect x="${w * .17}" y="${h * .2}" width="${w * .12}" height="${h * .55}"/><rect x="${w * .62}" y="${h * .28}" width="${w * .14}" height="${h * .47}"/><rect x="${w * .78}" y="${h * .4}" width="${w * .22}" height="${h * .35}"/></g><g fill="hsl(${a} 90% 70%)">${Array.from({ length: 14 }, (_, i) => `<rect x="${(i * 37) % (w * .9) + 6}" y="${h * .4 + (i * 13) % (h * .28)}" width="4" height="5"/>`).join('')}</g><path d="M${w * .3} ${h * .75}q${w * .16}-${h * .3} ${w * .32} 0" fill="none" stroke="${lt}" stroke-width="5"/><rect y="${h * .75}" width="${w}" height="${h * .25}" fill="hsl(${a} 50% 22%)"/>`
  ];
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Sample portfolio illustration">${sky}${S[k % 5]}</svg>`;
}
const shot = (p, i, w, h) => p.photos && p.photos[i] ? `<img src="${esc(p.photos[i].url)}" alt="Photo by ${esc(p.name)}" loading="lazy">` : scene(p.hue, (p.id + i * 2) % 5, w, h);
const initials = n => String(n || '?').split(/\s+/).filter(w => /\w/.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const av = (name, hue = 40, sz = 44) => `<svg width="${sz}" height="${sz}" viewBox="0 0 44 44" aria-hidden="true" style="flex:none;border-radius:50%"><circle cx="22" cy="22" r="22" fill="hsl(${hue} 62% 58%)"/><text x="22" y="27.5" text-anchor="middle" font-size="15" font-weight="800" fill="#ffffff" font-family="Plus Jakarta Sans,sans-serif">${esc(initials(name))}</text></svg>`;
const stars = r => r ? `<span class="star">★ ${Number(r).toFixed(1)}</span>` : '<span class="mute">New</span>';

/* ================= app state ================= */
const st = { user: null, unread: 0, es: null };
let cur = { actions: {} }, curPath = '', navToken = 0;
const main = $('#main');

/* ================= theme ================= */
function getTheme() { try { return JSON.parse(localStorage.getItem('jubilee-theme')) || {}; } catch (e) { return {}; } }
function setTheme(t) {
  const next = { ...getTheme(), ...t };
  try { localStorage.setItem('jubilee-theme', JSON.stringify(next)); } catch (e) { }
  const r = document.documentElement;
  if (next.mode && next.mode !== 'system') r.dataset.theme = next.mode; else delete r.dataset.theme;
  if (next.accent && next.accent !== 'violet') r.dataset.accent = next.accent; else delete r.dataset.accent;
}
const isDark = () => { const m = getTheme().mode; return m === 'dark' || ((!m || m === 'system') && matchMedia('(prefers-color-scheme: dark)').matches); };

/* ================= toasts, sound, modal ================= */
let ac = null;
document.addEventListener('pointerdown', () => { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } }, { once: true });
function chime() { if (!ac) return; try { const t = ac.currentTime; [[880, 0], [1318.5, .12]].forEach(([f, s]) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0, t + s); g.gain.linearRampToValueAtTime(.1, t + s + .02); g.gain.exponentialRampToValueAtTime(.001, t + s + .6); o.connect(g).connect(ac.destination); o.start(t + s); o.stop(t + s + .7); }); } catch (e) { } }
function toast(text, link) {
  const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(text)}</span>${link ? `<a href="${esc(link)}">View</a>` : ''}`;
  $('#toasts').append(el); setTimeout(() => el.remove(), 5000);
}
function modal(html, actions = {}) {
  const m = $('#modal'); m.innerHTML = `<div class="ov" data-close="1"><div class="dialog" role="dialog" aria-modal="true">${html}</div></div>`;
  m.actions = actions;
  const f = m.querySelector('button.btn.dark, button.btn.acc, input, button'); f && f.focus();
}
const closeModal = () => { $('#modal').innerHTML = ''; };
$('#modal').addEventListener('click', e => {
  if (e.target.dataset.close) return closeModal();
  const el = e.target.closest('[data-mact]'); if (el && $('#modal').actions[el.dataset.mact]) $('#modal').actions[el.dataset.mact](el);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); $('.menu') && $('.menu').remove(); } });

/* ================= nav ================= */
function paintNav() {
  const u = st.user, path = curPath;
  const L = !u ? [['#/search', 'Find photographers'], ['#/signup?role=photographer', 'For photographers']]
    : u.role === 'couple' ? [['#/search', 'Find photographers'], ['#/favourites', 'Favourites'], ['#/bookings', 'My bookings']]
    : u.role === 'photographer' ? [['#/studio', 'Studio'], ['#/studio/packages', 'Packages'], ['#/studio/calendar', 'Calendar'], ['#/search', 'Browse']]
    : [['#/admin', 'Admin'], ['#/search', 'Browse']];
  const active = h => { const p = h.slice(1).split('?')[0]; return path === p || (p !== '/' && p !== '/studio' && path.startsWith(p + '/')) || (p === '/studio' && (path === '/studio' || path.startsWith('/studio/bookings'))); };
  $('#links').innerHTML = L.map(([h, t]) => `<a href="${h}" ${active(h) ? 'aria-current="page"' : ''}>${t}</a>`).join('');
  $('#navRight').innerHTML = `<button class="icon-btn" data-act="toggleTheme" aria-label="Switch to ${isDark() ? 'light' : 'dark'} mode">${isDark() ? I.sun : I.moon}</button>` + (u
    ? `<button class="icon-btn" data-act="openNotifs" aria-label="Notifications${st.unread ? ', ' + st.unread + ' unread' : ''}">${I.bell}${st.unread ? `<b>${st.unread > 9 ? '9+' : st.unread}</b>` : ''}</button>
       <button class="avatar-btn" data-act="openMenu" aria-label="Account menu">${av(u.name, u.role === 'photographer' ? 262 : 200, 34)}<span class="hide-m">${esc(first(u.name))}</span></button>`
    : `<a class="nbtn hide-m" href="#/login">Log in</a><a class="nbtn fill" href="#/signup">Sign up</a>`);
  const T = !u ? [['#/', 'Home', I.home], ['#/search', 'Explore', I.search], ['#/login', 'Log in', I.user]]
    : u.role === 'couple' ? [['#/search', 'Explore', I.search], ['#/favourites', 'Saved', I.heartO], ['#/bookings', 'Bookings', I.cal], ['#/settings', 'Account', I.user]]
    : u.role === 'photographer' ? [['#/studio', 'Studio', I.grid], ['#/studio/calendar', 'Calendar', I.cal], ['#/studio/packages', 'Packages', I.box], ['#/settings', 'Account', I.user]]
    : [['#/admin', 'Admin', I.shield], ['#/search', 'Explore', I.search], ['#/settings', 'Account', I.user]];
  // Floating Vibe Match button: for guests and couples on browsing pages only.
  const fab = $('#vibeFab'), showFab = (!u || u.role === 'couple') && ['/', '/search', '/favourites', '/bookings'].concat(path.startsWith('/p/') ? [path] : []).includes(path);
  fab.hidden = !showFab; fab.querySelector('.fab-ic').innerHTML = I.spark; document.body.classList.toggle('has-fab', showFab);
  $('#tabbar').innerHTML = T.map(([h, t, i]) => `<a href="${h}" ${path === h.slice(1) ? 'aria-current="page"' : ''}>${i}${t}</a>`).join('');
}
const globalActions = {
  toggleTheme() { setTheme({ mode: isDark() ? 'light' : 'dark' }); paintNav(); },
  async openNotifs(el) {
    if ($('.menu')) return $('.menu').remove();
    let d = { notifications: [] }; try { d = await api('/notifications'); } catch (e) { }
    const m = document.createElement('div'); m.className = 'menu';
    m.innerHTML = `<div class="hd row"><b class="grow">Notifications</b></div>${d.notifications.length ? d.notifications.map(n => `<a class="notif ${n.read_at ? '' : 'unread'}" href="${esc(n.link || '#/')}">${esc(n.text)}<small>${ago(n.created_at)}</small></a>`).join('') : '<p class="pad mute">You’re all caught up.</p>'}`;
    document.body.append(m);
    if (st.unread) { st.unread = 0; paintNav(); api('/notifications/read', { body: {} }).catch(() => { }); }
  },
  openMenu() {
    if ($('.menu')) return $('.menu').remove();
    const u = st.user, m = document.createElement('div'); m.className = 'menu';
    m.innerHTML = `<div class="hd"><b>${esc(u.name)}</b><div class="mute small">${esc(u.email)} · ${accountLabel(u)}</div></div>
      ${u.role === 'photographer' ? `<a href="#/p/${u.id}">View my public profile</a><a href="#/studio/profile">Edit profile</a><a href="#/studio/portfolio">Portfolio</a>` : ''}
      ${u.role === 'couple' ? '<a href="#/bookings">My bookings</a><a href="#/favourites">Favourites</a>' : ''}
      <a href="#/inbox">Email inbox</a>${u.role === 'admin' ? '<a href="#/admin?tab=payments">Payments</a>' : ''}<a href="#/settings">Settings</a><button data-act="logout">Log out</button>`;
    document.body.append(m);
  },
  async logout() { await api('/auth/logout', { body: {} }).catch(() => { }); st.user = null; st.es && st.es.close(); st.es = null; $('.menu') && $('.menu').remove(); go('#/'); paintNav(); toast('You’re logged out.'); }
};
document.addEventListener('click', e => {
  const menu = $('.menu'); if (menu && !e.target.closest('.menu') && !e.target.closest('[data-act=openMenu],[data-act=openNotifs]')) menu.remove();
  if (menu && e.target.closest('.menu a')) menu.remove();
  const el = e.target.closest('[data-act]:not(form)'); if (!el || el.closest('#modal')) return;
  const fn = cur.actions[el.dataset.act] || globalActions[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('submit', e => { const f = e.target.closest('form[data-act]'); if (!f) return; e.preventDefault(); const fn = cur.actions[f.dataset.act]; fn && fn(f, new FormData(f)); });
document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (!el) return; const fn = cur.actions[el.dataset.change]; fn && fn(el, e); });

/* ================= live updates ================= */
function connect() {
  if (st.es || !st.user || !window.EventSource) return;
  const es = new EventSource('/api/events'); st.es = es;
  es.addEventListener('notification', ev => { const d = JSON.parse(ev.data); st.unread++; paintNav(); toast(d.text, d.link); chime(); });
  ['booking', 'message', 'changed'].forEach(t => es.addEventListener(t, ev => { cur.live && cur.live(t, JSON.parse(ev.data)); }));
}

/* ================= router ================= */
const routes = [];
const route = (pattern, fn, opts = {}) => routes.push({ re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn, opts });
const go = h => { if (location.hash === h) render(); else location.hash = h; };
async function render() {
  const raw = location.hash.slice(1) || '/', [path, qs] = raw.split('?'), q = new URLSearchParams(qs || '');
  const samePage = path === curPath; curPath = path; paintNav();
  const r = routes.find(r => r.re.test(path)); const token = ++navToken;
  if (!samePage) { main.innerHTML = '<div class="loading"><span class="spin"></span></div>'; window.scrollTo(0, 0); }
  try {
    if (!r) throw Object.assign(new Error('Page not found'), { status: 404 });
    if (r.opts.roles) {
      if (!st.user) return go('#/login?next=' + encodeURIComponent('#' + raw));
      if (!r.opts.roles.includes(st.user.role)) throw Object.assign(new Error(`This page is for ${r.opts.roles.join(' or ')} accounts.`), { status: 403 });
    }
    const page = await r.fn(r.re.exec(path).groups || {}, q);
    if (token !== navToken) return;
    cur = page; paint();
    document.title = (page.title ? page.title + ' · ' : '') + 'Jubilee';
    if (!samePage) main.focus({ preventScroll: true });
  } catch (err) {
    if (token !== navToken) return;
    cur = { actions: {} };
    main.innerHTML = `<div class="wrap page"><div class="empty"><h2 style="font-size:28px;margin-bottom:8px">${err.status === 404 ? 'We couldn’t find that' : 'Something went wrong'}</h2><p>${esc(err.message)}</p><p style="margin-top:16px"><a class="btn dark" href="#/">Back to home</a></p></div></div>`;
  }
}
function paint() { main.innerHTML = cur.view(); cur.after && cur.after(); }
const refresh = () => render();
window.addEventListener('hashchange', render);

/* ================= shared components ================= */
// Test-mode card checkout. pay(card) must return a promise; throwing shows the error in the form.
function cardModal({ title, amount, sub, button, pay }) {
  modal(`<form id="cardForm" class="stack" novalidate>
    <div><div class="row"><h2 style="font-size:24px" class="grow">${esc(title)}</h2><span class="tag" style="background:var(--acc-soft);color:var(--ink);border:1px solid var(--acc)">Test mode</span></div><p class="mute">${sub}</p></div>
    <div class="paycard"><div>Amount due<small>Secure checkout · Jubilee Pay</small></div><div style="font-size:24px">${gbp(amount)}</div></div>
    <label class="f">Name on card<input name="name" autocomplete="cc-name" required value="${esc(st.user ? st.user.name : '')}"></label>
    <label class="f">Card number<input name="number" inputmode="numeric" autocomplete="cc-number" placeholder="1234 1234 1234 1234" maxlength="23" required></label>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><label class="f">Expiry<input name="exp" inputmode="numeric" autocomplete="cc-exp" placeholder="MM/YY" maxlength="5" required></label>
    <label class="f">Security code<input name="cvc" inputmode="numeric" autocomplete="cc-csc" placeholder="123" maxlength="4" required></label></div>
    <div class="chips" aria-label="Test cards"><span class="tiny mute" style="align-self:center">Test cards:</span><button type="button" class="chip" data-card="4242 4242 4242 4242">Succeeds</button><button type="button" class="chip" data-card="4000 0000 0000 0002">Declined</button><button type="button" class="chip" data-card="4000 0000 0000 9995">No funds</button></div>
    <p class="mute tiny">Test mode: no real money is taken. Use 4242 4242 4242 4242, any future date and any 3 digits.</p>
    <div class="paybar"><p class="err" id="cardErr" role="alert" style="min-height:0"></p>
    <button class="btn acc big wide" id="payBtn">${esc(button || 'Pay ' + gbp(amount))}</button>
    <button type="button" class="btn wide" data-close="1">Cancel</button></div></form>`);
  const f = $('#cardForm'), num = f.elements.number, exp = f.elements.exp;
  num.addEventListener('input', () => { num.value = num.value.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 '); });
  exp.addEventListener('input', e => { let v = exp.value.replace(/\D/g, '').slice(0, 4); if (v.length > 2) v = v.slice(0, 2) + '/' + v.slice(2); exp.value = v; });
  f.addEventListener('click', e => { const c = e.target.closest('[data-card]'); if (!c) return; num.value = c.dataset.card; const d = new Date(); exp.value = '12/' + String((d.getFullYear() + 3) % 100).padStart(2, '0'); f.elements.cvc.value = '123'; $('#cardErr').textContent = ''; });
  f.elements.number.focus({ preventScroll: true });
  f.addEventListener('submit', async e => {
    e.preventDefault(); const btn = $('#payBtn'), label = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Processing\u2026'; $('#cardErr').textContent = '';
    try { await new Promise(r => setTimeout(r, 700)); await pay(Object.fromEntries(new FormData(f))); }
    catch (err) { if (!$('#cardForm')) return; $('#cardErr').textContent = err.message; btn.disabled = false; btn.innerHTML = label; }
  });
}
const KIND = { deposit: 'Deposit', balance: 'Balance', refund: 'Refund' };
function receipt(b, pay) {
  modal(`<div class="stack"><div class="row"><h2 class="grow" style="font-size:24px">Receipt</h2><span class="tag ${pay.kind === 'refund' ? 't-cancelled' : 't-confirmed'}">${pay.kind === 'refund' ? 'Refunded' : 'Paid'}</span></div>
    <div class="sum"><div><span>Reference</span><span>${esc(pay.reference)}</span></div><div><span>Date</span><span>${new Date(pay.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span></div>
    <div><span>For</span><span>${esc(KIND[pay.kind])} · ${esc(b.package_name)} with ${esc(b.photographer_name)}</span></div><div><span>Shoot date</span><span>${midDate(b.date)}</span></div>
    <div><span>Card</span><span>${esc(pay.card_brand)} •••• ${esc(pay.card_last4)}</span></div><div class="tot"><span>${pay.kind === 'refund' ? 'Refunded' : 'Amount paid'}</span><span>${gbp(pay.amount)}</span></div></div>
    <p class="mute tiny">Test-mode payment. A copy was emailed to ${esc(b.couple_email || 'you')}.</p><button class="btn wide" data-close="1">Close</button></div>`);
}

function calendar(month, isFree, selected) {
  const m = month, firstDay = (new Date(m.getFullYear(), m.getMonth(), 1).getDay() + 6) % 7, n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  let cells = '<i></i>'.repeat(firstDay);
  for (let d = 1; d <= n; d++) { const k = iso(new Date(m.getFullYear(), m.getMonth(), d)), ok = isFree(k); cells += `<button type="button" data-act="calPick" data-date="${k}" ${ok ? '' : 'disabled'} aria-pressed="${selected === k}" aria-label="${d} ${MON[m.getMonth()]}${ok ? '' : ', unavailable'}">${d}</button>`; }
  return `<div class="cal"><div class="cal-h"><button type="button" data-act="calMove" data-d="-1" aria-label="Previous month">‹</button><span>${m.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</span><button type="button" data-act="calMove" data-d="1" aria-label="Next month">›</button></div>
  <div class="days">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span>${d}</span>`).join('')}${cells}</div></div>`;
}
const monthOf = s => { const d = s ? parse(s) : new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; };
function moveMonth(month, d) { const m = new Date(month); m.setMonth(m.getMonth() + d); return m < monthOf() ? month : m; }

/* ---- Vibe Match helpers ---- */
// Illustrated sample of each style: the same kind of scene, graded the way that style looks.
const STYLE_ART = {
  'bright-airy': [45, 0, 'brightness(1.28) saturate(.55) contrast(.8)'], cinematic: [200, 4, 'contrast(1.35) saturate(1.25) brightness(.78)'],
  editorial: [10, 2, 'grayscale(.55) contrast(1.45) brightness(1.05)'], traditional: [32, 2, 'sepia(.35) saturate(.9)'],
  documentary: [30, 0, 'grayscale(1) contrast(1.2)'], romantic: [345, 0, 'saturate(.85) brightness(1.1) contrast(.9)'], vibrant: [300, 3, 'saturate(1.9) contrast(1.05)']
};
// A sample photo that shows each style; falls back to the illustration if a style has none.
const STYLE_PHOTO = { 'bright-airy': 'style-bright', cinematic: 'james-2', editorial: 'james-1', traditional: 'grace-1', documentary: 'kofi-4', romantic: 'amara-1', vibrant: 'priya-1' };
function styleArt(k, w = 320, h = 220) {
  if (STYLE_PHOTO[k]) return `<img src="/sample/${STYLE_PHOTO[k]}.jpg" alt="" loading="lazy">`;
  const [hue, sc, f] = STYLE_ART[k] || [40, 0, 'none']; return scene(hue, sc, w, h).replace('<svg ', `<svg style="filter:${f}" `);
}
const styleChips = (keys, matched = []) => keys.map((k, i) => `<span class="stag ${matched.includes(k) ? 'hit' : ''}">${i === 0 ? '★ ' : ''}${esc(styleName(k))}</span>`).join('');
// Reads the light, colour and contrast of an image and guesses which styles it looks like.
function analyzeImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Couldn\u2019t read that image.')); };
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, 96, 96); const d = x.getImageData(0, 0, 96, 96).data; URL.revokeObjectURL(url);
      let n = 0, L = 0, L2 = 0, S = 0, lit = 0, warm = 0, pink = 0, darkBlue = 0, darks = 0, brightWarm = 0, brights = 0;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = .2126 * r + .7152 * g + .0722 * b, sat = mx ? (mx - mn) / mx : 0;
        n++; L += l; L2 += l * l; if (l > .15) { S += sat; lit++; } warm += r - b; pink += (r + b) / 2 - g;
        if (l < .35) { darks++; darkBlue += b - r; } if (l > .6) { brights++; brightWarm += r - b; }
      }
      L /= n; S = lit ? S / lit : 0; warm /= n; pink /= n; const C = Math.sqrt(Math.max(0, L2 / n - L * L)); const tealOrange = (darks ? darkBlue / darks : 0) + (brights ? brightWarm / brights : 0);
      const clamp = v => Math.max(0, Math.min(1, v));
      const sc = {
        'bright-airy': clamp((L - .55) * 4) * clamp(1 - (C - .18) * 4) * clamp(1.2 - S * 1.6),
        cinematic: clamp((darks / n - .35) * 3) * clamp((C - .12) * 5) + clamp(tealOrange * 2) * clamp((.45 - L) * 4) * .6,
        editorial: clamp((C - .22) * 5) * clamp(1 - Math.abs(S - .22) * 3) * clamp(1 - Math.abs(L - .5) * 2),
        traditional: clamp(1 - Math.abs(L - .5) * 3) * clamp(1 - Math.abs(S - .32) * 3) * clamp(1 - Math.abs(C - .2) * 4) * .85,
        documentary: (clamp((.1 - S) * 12) + clamp((.22 - S) * 3) * clamp(1 - Math.abs(L - .45) * 2) * .5) * clamp(1 - (L - .62) * 4),
        romantic: clamp(warm * 5) * clamp((L - .4) * 3) * clamp(1 - (C - .15) * 4) + clamp(pink * 8) * .5,
        vibrant: clamp((S - .38) * 3.2) * clamp((lit / n - .3) * 2.5)
      };
      const ranked = Object.entries(sc).sort((a, b) => b[1] - a[1]), top = ranked.filter(([, v]) => v >= .28).slice(0, 2).map(([k]) => k);
      resolve({ styles: top.length ? top : [ranked[0][0]], stats: { brightness: L, saturation: S, contrast: C } });
    };
    img.src = url;
  });
}

function proCard(p, opts = {}) {
  const avail = p.available;
  return `<a class="pc ${avail === false ? 'dim' : ''}" href="#/p/${p.id}?${new URLSearchParams(Object.entries({ date: opts.date || '', occasion: opts.occasion || '' }).filter(x => x[1]))}" aria-label="${esc(p.name)}, from ${gbp(p.from_price)}">
   <div class="ph">${shot(p, 0, 320, 220)}<div>${shot(p, 1, 160, 110)}${shot(p, 2, 160, 110)}</div></div>
   ${avail != null ? `<span class="pill ${avail ? 'ok' : 'no'}">${avail ? 'Free on your date' : 'Booked that day'}</span>` : ''}
   ${p.match != null ? `<span class="match" title="Vibe Match score">${p.match}% match</span>` : ''}
   ${st.user && st.user.role === 'couple' ? `<button class="heart" data-act="fav" data-id="${p.id}" aria-pressed="${!!p.favourite}" aria-label="${p.favourite ? 'Remove from' : 'Save to'} favourites">${p.favourite ? I.heart : I.heartO}</button>` : ''}
   <div class="pi">${av(p.name, p.hue)}<div><h3>${esc(p.name)}</h3><p>${stars(p.rating)} (${p.review_count}) · ${esc(p.area)}</p></div><div class="from">from<b>${gbp(p.from_price)}</b></div></div>
   ${p.styles && p.styles.length ? `<div class="stags">${styleChips(p.styles, p.matched || [])}</div>` : ''}</a>`;
}
async function toggleFav(el, list) {
  if (!st.user) return go('#/login?next=' + encodeURIComponent(location.hash));
  const id = Number(el.dataset.id), on = el.getAttribute('aria-pressed') !== 'true';
  try { await api('/favourites/' + id, { method: on ? 'POST' : 'DELETE' }); } catch (e) { return toast(e.message); }
  const p = list.find(x => x.id === id); if (p) p.favourite = on;
  el.setAttribute('aria-pressed', on); el.innerHTML = on ? I.heart : I.heartO; el.setAttribute('aria-label', (on ? 'Remove from' : 'Save to') + ' favourites');
  toast(on ? 'Saved to favourites' : 'Removed from favourites');
}
function map(list, onDate) {
  return `<div class="map"><svg viewBox="0 0 320 150" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Map of photographers around Birmingham">
  <rect x="-600" y="-300" width="1520" height="750" fill="var(--sunk)"/>
  <g stroke="var(--card)" stroke-width="5" fill="none" stroke-linecap="round"><path d="M-600 70H920M160 -300V450M-160 -125L480 275M-170 265L500 -115M-600 20H-100M420 125H920"/><circle cx="165" cy="75" r="38"/><circle cx="165" cy="75" r="110"/></g>
  <path d="M-600 110C-300 100 -100 110 0 96C60 90 100 70 160 80S260 60 320 66S600 40 920 60" stroke="#8ab6c8" stroke-width="4" fill="none" opacity=".8"/>
  <circle cx="165" cy="75" r="3.5" fill="var(--mute)"/><rect x="134" y="86" width="62" height="20" rx="8" fill="var(--line)"/><text x="165" y="99.5" text-anchor="middle" font-size="9" font-weight="800" fill="var(--mute)">City Centre</text>
  ${list.map(p => { const ok = !onDate || p.available; return `<a href="#/p/${p.id}${onDate ? '?date=' + onDate : ''}" class="pin" aria-label="${esc(p.name)}, from ${gbp(p.from_price)}"><g transform="translate(${p.map_x} ${p.map_y})"><path d="M0 0c-8-10-12-14-12-20a12 12 0 0 1 24 0c0 6-4 10-12 20z" fill="${ok ? 'var(--acc)' : '#b9b9c6'}"/><circle cy="-20" r="6" fill="#fff"/><text y="10" text-anchor="middle" font-size="8.5" font-weight="800" fill="var(--ink)">${gbp(p.from_price)}</text></g></a>`; }).join('')}
  </svg></div>`;
}

/* ---- calendar sync panel (used by studio calendar and My bookings) ---- */
function syncPanel(c, isPro) {
  const imp = c.import;
  return `<div class="syncbox">
    <section class="card pad stack"><div><h2 style="font-size:20px">${isPro ? 'Send bookings to your calendar' : 'Add bookings to your calendar'}</h2>
      <p class="mute small">Subscribe once and every ${isPro ? 'booking (and pending request)' : 'booking'} appears in Google Calendar, Apple Calendar or Outlook, and updates automatically.</p></div>
      <div class="copy"><input class="in" readonly value="${esc(c.feed)}" aria-label="Your private calendar link" id="feedUrl"><button class="btn" data-act="copyFeed">Copy</button></div>
      <div class="row"><a class="btn dark" href="${esc(c.google)}" target="_blank" rel="noopener">Add to Google Calendar</a><a class="btn" href="${esc(c.webcal)}">Apple / Outlook</a></div>
      ${c.local ? '<p class="banner tiny" style="margin:0">You’re running Jubilee on this computer, so online calendars like Google can’t reach this link yet. It works once Jubilee is online. Apple Calendar on this computer can subscribe now.</p>' : ''}
      <p class="mute tiny">This link is private. <button class="link" data-act="resetFeed">Make a new link</button> if you shared it by mistake.</p></section>
    ${isPro ? `<section class="card pad stack"><div><h2 style="font-size:20px">Block days from your own calendar</h2>
      <p class="mute small">Connect the calendar you already use. Any day with an event there is closed on Jubilee automatically, so you never get double-booked. Re-checked every 30 minutes.</p></div>
      ${imp && imp.last_synced ? `<div class="banner" style="margin:0"><b>Connected${imp.source === 'file' ? ' (from file)' : ''}</b> · ${imp.busy_days} busy day${imp.busy_days === 1 ? '' : 's'} blocked · synced ${ago(imp.last_synced)}${imp.last_error ? `<br><span style="color:var(--bad)">Last sync failed: ${esc(imp.last_error)}</span>` : ''}</div>` : imp && imp.last_error ? `<p class="err">${esc(imp.last_error)}</p>` : ''}
      <form data-act="importUrl" class="stack" style="gap:8px"><label class="f">Your calendar’s iCal address<input name="url" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" value="${esc(imp && imp.url || '')}"></label>
        <div class="row"><button class="btn dark">${imp && imp.source === 'url' ? 'Sync now' : 'Connect'}</button>${imp ? '<button type="button" class="btn danger" data-act="disconnect">Disconnect</button>' : ''}</div></form>
      <details><summary class="small" style="cursor:pointer;font-weight:700">Where do I find this link?</summary><div class="small mute stack" style="gap:6px;margin-top:8px">
        <p><b>Google Calendar:</b> Settings → click your calendar → <i>Integrate calendar</i> → copy <i>Secret address in iCal format</i>.</p>
        <p><b>Outlook:</b> Settings → Calendar → Shared calendars → <i>Publish a calendar</i> → copy the ICS link.</p>
        <p><b>Apple iCloud:</b> Calendar app → share icon next to the calendar → <i>Public Calendar</i> → copy link.</p></div></details>
      <label class="small" style="font-weight:700">Or upload an .ics file <input type="file" accept=".ics,text/calendar" data-change="icsFile" style="display:block;margin-top:6px;font-weight:500"></label></section>` : ''}
  </div>`;
}
const syncActions = (reload) => ({
  async copyFeed() { const i = $('#feedUrl'); try { await navigator.clipboard.writeText(i.value); toast('Calendar link copied.'); } catch (e) { i.select(); toast('Press Ctrl+C to copy.'); } },
  resetFeed() { modal(`<h2 style="font-size:22px">Make a new calendar link?</h2><p class="mute" style="margin:8px 0 16px">The old link stops working, so you’ll need to subscribe again with the new one.</p><button class="btn dark wide" data-mact="yes">Make new link</button><button class="btn wide" style="margin-top:8px" data-close="1">Keep current link</button>`, { async yes() { closeModal(); await api('/calendar/reset', { body: {} }); toast('New link created.'); reload(); } }); },
  async importUrl(f, fd) { const b = f.querySelector('button'); b.disabled = true; b.textContent = 'Syncing…'; try { const r = await api('/studio/calendar/import', { body: { url: fd.get('url') } }); toast(`Synced: ${r.busy_days} busy day${r.busy_days === 1 ? '' : 's'} blocked.`); } catch (e) { toast(e.message); } reload(); },
  async icsFile(el) { const f = el.files[0]; if (!f) return; try { const r = await api('/studio/calendar/import', { body: { ics: await f.text() } }); toast(`Imported: ${r.busy_days} busy day${r.busy_days === 1 ? '' : 's'} blocked.`); } catch (e) { toast(e.message); } reload(); },
  async disconnect() { await api('/studio/calendar/import', { method: 'DELETE' }); toast('Calendar disconnected. Those days are open again.'); reload(); }
});

/* ================= pages ================= */
route('/', async () => {
  let top = []; try { top = (await api('/photographers?sort=rating')).photographers.slice(0, 3); } catch (e) { }
  const tomorrow = iso(new Date(Date.now() + 864e5)), h = top[0] || { hue: 38, id: 1 };
  return {
    title: 'Book a photographer as easily as a taxi',
    view: () => `
    <section class="hero"><div class="wrap">
      <div><p class="eyebrow">Weddings · Dedications · Thanksgivings · Graduations · and more</p>
        <h1>Book a photographer as easily as <em>a taxi.</em></h1>
        <p class="lead">No more endless DMs and packages you can’t compare. Pick your date, see who’s free, compare set-price packages and book in minutes.</p>
        <form class="searchbox" data-act="search" aria-label="Search photographers">
          <label>Occasion<select name="occasion">${OCC.map(o => `<option>${esc(o)}</option>`).join('')}</select></label>
          <label>Date<input type="date" name="date" min="${tomorrow}"></label>
          <label>Area<select name="area"><option value="">All of Birmingham</option>${AREAS.slice(0, 6).map(a => `<option>${a}</option>`).join('')}</select></label>
          <button class="btn acc big">Find photographers</button>
        </form></div>
      <div class="hero-art" aria-hidden="true"><div class="orbit"></div><div class="orbit two"></div><div class="sun"></div>
        <div class="shot s1"><img src="/sample/amara-1.jpg" alt=""></div><div class="shot s2"><img src="/sample/priya-1.jpg" alt=""></div>
        <div class="ping"><i></i>New booking · Chiamaka & Kwame</div></div>
    </div></section>
    <section class="band"><div class="wrap">
      <h2>How Jubilee works</h2><p class="mute">Three steps, no back-and-forth.</p>
      <div class="steps">
        <div class="card"><b>1</b><h3>Pick your day</h3><p class="mute">Tell us the occasion and date and we show you who’s actually free.</p></div>
        <div class="card"><b>2</b><h3>Compare packages</h3><p class="mute">Every photographer offers set-price packages, side by side, with portfolios and reviews.</p></div>
        <div class="card"><b>3</b><h3>Book and relax</h3><p class="mute">Pay a 20% deposit, chat with your photographer and track everything in one place.</p></div>
      </div></div></section>
    ${top.length ? `<section class="band" style="padding-top:0"><div class="wrap"><div class="page-h"><div><h2>Top-rated in Birmingham</h2><p class="mute">Loved by individuals, couples and families.</p></div><a class="btn" href="#/search">See all photographers</a></div>
      <div class="grid">${top.map(p => proCard(p)).join('')}</div></div></section>` : ''}
    <section class="band" style="padding-top:0"><div class="wrap card pad" style="padding:28px"><div class="vibe-cta"><div><p class="eyebrow">New · Vibe Match</p><h2>Know the look, not the lingo?</h2>
      <p class="mute" style="font-size:17px;margin:8px 0 18px">Tap the photos that feel like you or upload your Pinterest saves. We\u2019ll match you with photographers who shoot that way.</p><a class="btn dark big" href="#/vibe">Find my vibe</a></div>
      <div class="styles">${STYLES.slice(0, 6).map(x => `<a class="sc" href="#/vibe?styles=${x.key}" style="text-decoration:none"><div class="art">${styleArt(x.key, 200, 120)}</div><div class="tx"><b>${esc(x.name)}</b></div></a>`).join('')}</div></div></div></section>
    <section class="band pros-band"><div class="wrap"><div><h2>Are you a photographer?</h2><p>Set your own packages and prices, open your calendar, and get bookings straight to your dashboard.</p>
      <ul><li>Choose exactly which packages you offer</li><li>Deposits paid up front</li><li>Live notifications for every booking and message</li></ul></div>
      <a class="btn dark big" href="#/signup?role=photographer">Join as a photographer</a></div></section>
    <footer class="foot"><div class="wrap"><span><b style="color:var(--on-dark)">Jubilee</b> · built at the Faith Builders hackathon</span><span>Sample photographers and reviews for demo purposes. Payments are simulated.</span></div></footer>`,
    actions: {
      search(f, fd) { const q = new URLSearchParams(); for (const [k, v] of fd) if (v) q.set(k, v); go('#/search?' + q); },
      fav: (el) => toggleFav(el, top)
    }
  };
});

async function searchPage(_p, q, favOnly) {
  const params = new URLSearchParams(q); if (favOnly) params.set('favourites', '1');
  const data = await api('/photographers?' + params);
  const list = data.photographers, date = q.get('date') || '', set = (k, v) => { const n = new URLSearchParams(q); v ? n.set(k, v) : n.delete(k); go('#/' + (favOnly ? 'favourites' : 'search') + '?' + n); };
  const max = Number(q.get('maxPrice')) || 0, nFree = list.filter(p => p.available).length;
  return {
    title: favOnly ? 'Favourites' : 'Find photographers',
    view: () => `<div class="wrap page">
      <div class="page-h"><div><h1>${favOnly ? 'Your favourites' : 'Photographers in Birmingham'}</h1><p class="mute">${date ? `${nFree} of ${list.length} free on ${longDate(date)}` : `${list.length} photographer${list.length === 1 ? '' : 's'}`}${q.get('occasion') ? ' · ' + esc(q.get('occasion')) : ''}</p></div>
      <label class="row small" style="font-weight:700">Sort <select class="in" style="width:auto" data-change="sort">${q.get('styles') ? '<option value="">Best match</option>' : ''}<option value="rating" ${q.get('sort') === 'rating' ? 'selected' : ''}>Top rated</option><option value="price" ${q.get('sort') === 'price' ? 'selected' : ''}>Lowest price</option><option value="reviews" ${q.get('sort') === 'reviews' ? 'selected' : ''}>Most reviewed</option></select></label></div>
      <div class="search">
        <aside class="card filters" aria-label="Filters"><details ${matchMedia('(max-width:860px)').matches ? '' : 'open'}><summary>Filters <span class="mute small">${[...q.keys()].filter(k => k !== 'sort').length ? 'On' : ''}</span></summary><div>
          <div><h3>Search</h3><input class="in" type="search" placeholder="Name, area or style" value="${esc(q.get('q') || '')}" data-change="q" aria-label="Search"></div>
          <div><h3>Occasion</h3><select class="in" data-change="occasion" aria-label="Occasion"><option value="">Any occasion</option>${OCC.map(o => `<option ${q.get('occasion') === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>
          <div><h3>Style</h3><div class="chips">${STYLES.map(x => { const on = (q.get('styles') || '').split(',').includes(x.key); return `<button class="chip" data-act="style" data-k="${x.key}" aria-pressed="${on}">${esc(x.name)}</button>`; }).join('')}</div>
            <a class="small" href="#/vibe" style="display:inline-block;margin-top:8px;font-weight:700">Not sure? Try Vibe Match →</a></div>
          <div><h3>Your date</h3><div class="row"><input class="in grow" type="date" min="${iso(new Date(Date.now() + 864e5))}" value="${esc(date)}" data-change="date" aria-label="Date">${date ? '<button class="btn" data-act="clearDate">Clear</button>' : ''}</div>
            ${date ? `<label class="ck" style="margin-top:8px"><input type="checkbox" data-change="onlyFree" ${q.get('onlyFree') === '1' ? 'checked' : ''}>Only show who’s free</label>` : ''}</div>
          <div><h3>Area</h3><select class="in" data-change="area"><option value="">All areas</option>${data.areas.map(a => `<option ${q.get('area') === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></div>
          <div><h3>Starting price up to <span id="maxOut">${max ? gbp(max) : 'any'}</span></h3><input type="range" min="200" max="800" step="50" value="${max || 800}" data-change="maxPrice" aria-label="Maximum starting price" oninput="document.getElementById('maxOut').textContent=this.value>=800?'any':'£'+this.value"></div>
          <div><h3>Rating</h3><div class="chips">${[['', 'Any'], ['4.5', '4.5+'], ['4.8', '4.8+']].map(([v, l]) => `<button class="chip" data-act="rating" data-v="${v}" aria-pressed="${(q.get('minRating') || '') === v}">${l}</button>`).join('')}</div></div>
          <button class="link" data-act="reset">Clear all filters</button>
        </div></details></aside>
        <div>${list.length ? map(list, date) + `<div class="grid">${list.map(p => proCard(p, { date, occasion: q.get('occasion') || '' })).join('')}</div>`
          : `<div class="empty">${favOnly ? 'No favourites yet. Tap the heart on a photographer to save them here.<p style="margin-top:14px"><a class="btn dark" href="#/search">Find photographers</a></p>' : 'No photographers match those filters. <button class="link" data-act="reset">Clear filters</button>'}</div>`}</div>
      </div></div>`,
    actions: {
      occasion: el => set('occasion', el.value), rating: el => set('minRating', el.dataset.v), clearDate: () => set('date', ''),
      sort: el => set('sort', el.value), q: el => set('q', el.value.trim()), area: el => set('area', el.value), date: el => set('date', el.value),
      style: el => { const cur = new Set((q.get('styles') || '').split(',').filter(Boolean)); cur.has(el.dataset.k) ? cur.delete(el.dataset.k) : cur.add(el.dataset.k); set('styles', [...cur].join(',')); },
      maxPrice: el => set('maxPrice', Number(el.value) >= 800 ? '' : el.value), onlyFree: el => set('onlyFree', el.checked ? '1' : ''),
      reset: () => go('#/' + (favOnly ? 'favourites' : 'search')), fav: el => { toggleFav(el, list); if (favOnly) setTimeout(refresh, 300); }
    },
    live: t => { if (t === 'booking' && date) refresh(); }
  };
}
route('/search', (p, q) => searchPage(p, q, false));

/* ---- Vibe Match ---- */
const vibe = { picked: new Set(), insp: [] }; // remembered while you browse
route('/vibe', async (_p, q) => {
  (q.get('styles') || '').split(',').filter(Boolean).forEach(k => vibe.picked.add(k));
  let results = null, occasion = q.get('occasion') || '', date = q.get('date') || '', busy = false;
  const wanted = () => { const w = new Map(); vibe.picked.forEach(k => w.set(k, 2)); vibe.insp.forEach(x => x.styles.forEach(k => w.set(k, (w.get(k) || 0) + 1))); return [...w].sort((a, b) => b[1] - a[1]).map(([k]) => k).slice(0, 4); };
  async function run() {
    const w = wanted(); if (!w.length) { results = null; paint(); return; }
    busy = true; paint();
    const qs = new URLSearchParams({ styles: w.join(',') }); if (occasion) qs.set('occasion', occasion); if (date) qs.set('date', date);
    try { results = (await api('/photographers?' + qs)).photographers; } catch (e) { toast(e.message); }
    busy = false; paint(); const r = $('#vibeResults'); r && r.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async function addFiles(files) {
    for (const f of [...files].filter(f => /^image\//.test(f.type)).slice(0, 6)) {
      try { const a = await analyzeImage(f); vibe.insp.push({ url: URL.createObjectURL(f), styles: a.styles, name: f.name }); } catch (e) { toast(e.message); }
    }
    paint();
  }
  return {
    title: 'Vibe Match',
    view: () => { const w = wanted(); return `<section class="vibe-hero"><div class="wrap"><p class="eyebrow">Vibe Match</p><h1>Know the look you love, but not <em>what it\u2019s called?</em></h1>
      <p>Tap the pictures that feel like you, or upload a few inspiration photos. Jubilee reads their light, colour and contrast and finds photographers whose work matches.</p></div></section>
      <div class="wrap page">
        <h2 class="sec" style="margin-top:0">1. Which of these feel like your day?</h2>
        <div class="styles">${STYLES.map(x => `<button class="sc" data-act="pick" data-k="${x.key}" aria-pressed="${vibe.picked.has(x.key)}"><div class="art">${styleArt(x.key)}</div><span class="tick" aria-hidden="true">✓</span><div class="tx"><b>${esc(x.name)}</b><span class="d">${esc(x.blurb)}</span></div></button>`).join('')}</div>
        <h2 class="sec">2. Got inspiration photos? <span class="mute" style="font-size:16px;font-weight:600">(optional)</span></h2>
        <label class="drop" id="vdrop"><b>Drop screenshots from Pinterest, Instagram or a friend\u2019s wedding</b><span class="mute small">Up to 6 images. They stay on your device: only the styles we detect are used for matching.</span><span class="btn dark">Upload inspiration</span><input type="file" accept="image/*" multiple data-change="files"></label>
        ${vibe.insp.length ? `<div class="insp">${vibe.insp.map((x, i) => `<figure><img src="${x.url}" alt="Inspiration ${i + 1}"><button class="x" data-act="rmInsp" data-i="${i}" aria-label="Remove">×</button><figcaption><span class="tiny mute" style="width:100%">Looks</span>${x.styles.map(k => `<span class="stag hit">${esc(styleName(k))}</span>`).join('')}</figcaption></figure>`).join('')}</div>` : ''}
        <h2 class="sec">3. Narrow it down <span class="mute" style="font-size:16px;font-weight:600">(optional)</span></h2>
        <div class="row"><select class="in" style="max-width:280px" data-change="occ" aria-label="Occasion"><option value="">Any occasion</option>${OCC.map(o => `<option ${o === occasion ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>
        <input class="in" style="max-width:220px" type="date" min="${iso(new Date(Date.now() + 864e5))}" value="${esc(date)}" data-change="date" aria-label="Date"></div>
        <div id="vibeResults" style="scroll-margin-top:90px">${busy ? '<div class="loading" style="min-height:200px"><span class="spin"></span></div>' : results ? `<h2 class="sec">Your matches ${results.length ? '' : ''}</h2>${results.length ? `<p class="mute" style="margin:-4px 0 16px">Matched on ${w.map(k => `<b>${esc(styleName(k))}</b>`).join(', ')}${occasion ? ' for ' + esc(occasion) : ''}${date ? ', free on ' + longDate(date) : ''}. ★ marks each photographer\u2019s signature style.</p><div class="grid">${results.map(p => proCard(p, { date, occasion })).join('')}</div>` : '<div class="empty">No photographers match that combination yet. Try fewer styles or another date.</div>'}` : ''}</div>
      </div>
      <div class="vbar"><div class="wrap"><div class="grow">${w.length ? `Looking for ${w.map(k => `<span class="stag hit">${esc(styleName(k))}</span>`).join(' ')}` : '<span class="mute">Pick at least one style or upload a photo</span>'}</div><button class="btn acc big" data-act="go" ${w.length ? '' : 'disabled'}>Find my photographer match</button></div></div>`; },
    after() {
      const d = $('#vdrop'); if (!d) return;
      ['dragenter', 'dragover'].forEach(t => d.addEventListener(t, e => { e.preventDefault(); d.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(t => d.addEventListener(t, e => { e.preventDefault(); d.classList.remove('over'); }));
      d.addEventListener('drop', e => addFiles(e.dataTransfer.files));
    },
    actions: {
      pick(el) { const k = el.dataset.k; vibe.picked.has(k) ? vibe.picked.delete(k) : vibe.picked.add(k); el.setAttribute('aria-pressed', vibe.picked.has(k)); const bar = $('.vbar'); if (bar) { const y = window.scrollY; paint(); window.scrollTo(0, y); } },
      files: el => addFiles(el.files), rmInsp(el) { vibe.insp.splice(Number(el.dataset.i), 1); paint(); },
      occ: el => { occasion = el.value; if (results) run(); }, date: el => { date = el.value; if (results) run(); },
      go: () => run(), fav: el => toggleFav(el, results || [])
    }
  };
});
route('/favourites', (p, q) => searchPage(p, q, true), { roles: ['couple', 'photographer', 'admin'] });

route('/p/:id', async ({ id }, q) => {
  const { photographer: p } = await api('/photographers/' + id);
  const off = new Set(p.unavailable), tmr = iso(new Date(Date.now() + 864e5));
  const free = k => k >= tmr && !off.has(k);
  const s = { pkg: Number(q.get('pkg')) || (p.packages.find(x => x.name === 'Standard') || p.packages[0] || {}).id, date: free(q.get('date') || '') ? q.get('date') : '', month: monthOf(q.get('date') || '') };
  const pk = () => p.packages.find(x => x.id === s.pkg) || p.packages[0];
  const ROWS = [['Coverage', x => x.hours + ' hrs'], ['Edited photos', x => x.photos + '+'], ['Online gallery', () => true], ['Engagement shoot', x => !!x.engagement_shoot], ['Second shooter', x => !!x.second_shooter], ['Printed album', x => !!x.album], ['Delivered in', x => x.delivery_days + ' days']];
  const isMe = st.user && st.user.id === p.id;
  const view = () => { const k = pk(); return `<div class="wrap page">
    ${!p.approved ? '<div class="banner">This profile is waiting for approval by the Jubilee team, so clients can’t see it yet.</div>' : ''}
    <div class="gal">${[0, 1, 2, 3, 4].map(i => `<div data-act="zoom" data-i="${i}" role="button" tabindex="0" aria-label="Open photo ${i + 1}">${shot(p, i, i ? 320 : 640, i ? 240 : 480)}</div>`).join('')}</div>
    <div class="prof"><div>
      <div class="who">${av(p.name, p.hue, 64)}<div class="grow"><h1>${esc(p.name)}</h1><p class="mute">${I.pin} ${esc(p.area)}, ${esc(p.city)}</p></div>
        ${st.user && st.user.role === 'couple' ? `<button class="btn" data-act="fav" data-id="${p.id}" aria-pressed="${p.favourite}">${p.favourite ? '♥ Saved' : '♡ Save'}</button>` : ''}${isMe ? '<a class="btn" href="#/studio/profile">Edit profile</a>' : ''}</div>
      <p style="font-size:18px">${esc(p.bio) || '<span class="mute">No bio yet.</span>'}</p>
      <div class="facts"><div><b>${p.rating ? '★ ' + Number(p.rating).toFixed(1) : 'New'}</b>${p.review_count} reviews</div><div><b>${esc(p.reply_time)}</b>usual reply</div><div><b>${p.years} yrs</b>experience</div><div><b>${gbp(p.from_price)}</b>starting price</div></div>
      ${p.styles.length ? `<p class="small" style="font-weight:800;margin:4px 0 6px">Style</p><div class="stags" style="padding:0;margin:0 0 14px">${styleChips(p.styles)}</div>` : ''}
      <p class="small" style="font-weight:800;margin:4px 0 6px">Occasions</p><div class="chips">${p.occasions.map(o => `<span class="chip" style="cursor:default">${esc(o)}</span>`).join('')}</div>
      <h2 class="sec">Compare packages</h2>
      <div class="scroll"><table class="cmp"><thead><tr><th><span class="mute small">Package</span></th>${p.packages.map(x => `<th class="${x.id === s.pkg ? 'sel' : ''}"><button class="link" style="text-decoration:none" data-act="pkg" data-id="${x.id}">${esc(x.name)}</button></th>`).join('')}</tr></thead><tbody>
        <tr><td>Price</td>${p.packages.map(x => `<td class="${x.id === s.pkg ? 'sel' : ''}"><b>${gbp(x.price)}</b></td>`).join('')}</tr>
        ${ROWS.map(([l, f]) => `<tr><td>${l}</td>${p.packages.map(x => { const v = f(x); return `<td class="${x.id === s.pkg ? 'sel' : ''}">${v === true ? '<span class="y" aria-label="Included">✓</span>' : v === false ? '<span class="n" aria-label="Not included">–</span>' : v}</td>`; }).join('')}</tr>`).join('')}
      </tbody></table></div>
      <h2 class="sec">Reviews ${p.rating ? `<span class="star" style="font-size:18px">★ ${Number(p.rating).toFixed(1)}</span> <span class="mute" style="font-size:16px;font-weight:600">· ${p.review_count}</span>` : ''}</h2>
      ${p.reviews.length ? p.reviews.map(r => `<div class="card rev"><div class="row"><b class="grow">${esc(r.author_name)}</b><span class="star" role="img" aria-label="${r.rating} out of 5 stars">${'★'.repeat(r.rating)}<span class="mute">${'☆'.repeat(5 - r.rating)}</span></span></div><p class="mute small">${esc(r.occasion)} · ${ago(r.created_at)}</p><p style="margin-top:6px">${esc(r.body)}</p></div>`).join('') : '<p class="mute">No reviews yet.</p>'}
    </div>
    <aside class="card side" aria-label="Book ${esc(p.name)}">
      <h2 style="font-size:22px">Book ${esc(first(p.name))}</h2>
      ${p.packages.map(x => `<button class="pk" data-act="pkg" data-id="${x.id}" aria-pressed="${x.id === s.pkg}"><div class="h"><h3>${esc(x.name)}</h3><b>${gbp(x.price)}</b></div><p>${x.hours} hrs · ${x.photos}+ photos${x.second_shooter ? ' · second shooter' : ''}${x.album ? ' · album' : ''}</p></button>`).join('')}
      <div><b style="font-size:15px">Pick your date</b><p class="mute tiny">Crossed-out dates are already booked.</p></div>
      ${calendar(s.month, free, s.date)}
      ${k ? `<div class="sum"><div><span>${esc(k.name)}</span><span>${gbp(k.price)}</span></div><div><span>Date</span><span>${s.date ? midDate(s.date) : 'Pick a date'}</span></div><div class="tot"><span>Deposit today (20%)</span><span>${gbp(k.price * .2)}</span></div></div>` : ''}
      <button class="btn dark big wide" data-act="book" ${s.date && k && !isMe ? '' : 'disabled'}>${s.date ? 'Continue to book' : 'Pick a date to continue'}</button>
    </aside></div></div>`; };
  return {
    title: p.name, view,
    actions: {
      pkg: el => { s.pkg = Number(el.dataset.id); paint(); },
      calPick: el => { s.date = el.dataset.date; paint(); },
      calMove: el => { s.month = moveMonth(s.month, Number(el.dataset.d)); paint(); },
      fav: async el => { await toggleFav(el, [p]); el.textContent = p.favourite ? '♥ Saved' : '♡ Save'; },
      zoom: el => modal(`<div style="margin:-8px">${p.photos[el.dataset.i] ? `<img class="lightbox" src="${esc(p.photos[el.dataset.i].url)}" alt="Photo by ${esc(p.name)}">` : `<div class="lightbox">${scene(p.hue, (p.id + el.dataset.i * 2) % 5, 900, 600)}</div>`}</div><button class="btn wide" style="margin-top:14px" data-close="1">Close</button>`),
      book: () => {
        const next = `#/book/${p.id}?pkg=${s.pkg}&date=${s.date}&occasion=${encodeURIComponent(q.get('occasion') || '')}`;
        if (!st.user) return go('#/login?next=' + encodeURIComponent(next));
        if (st.user.role !== 'couple') return toast('Log in with a booking account to make a booking.');
        go(next);
      }
    },
    live: t => { if (t === 'booking') api('/photographers/' + id).then(d => { d.photographer.unavailable.forEach(x => off.add(x)); if (s.date && !free(s.date)) s.date = ''; paint(); }).catch(() => { }); }
  };
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[role=button][data-act]')) e.target.click(); });

route('/book/:id', async ({ id }, q) => {
  const { photographer: p } = await api('/photographers/' + id);
  const k = p.packages.find(x => x.id === Number(q.get('pkg'))) || p.packages[0], date = q.get('date');
  if (!date || p.unavailable.includes(date)) return { view: () => `<div class="wrap page"><div class="empty">That date isn’t available any more. <a href="#/p/${p.id}">Pick another date</a></div></div>`, actions: {} };
  const occ = [q.get('occasion'), 'Wedding'].find(o => p.occasions.includes(o)) || p.occasions[0];
  let form = null;
  return {
    title: 'Book ' + p.name,
    view: () => `<div class="wrap page" style="max-width:980px">
      <a class="link" href="#/p/${p.id}?date=${date}&pkg=${k.id}">← Back to ${esc(p.name)}</a>
      <h1 style="font-size:36px;font-weight:900;margin:12px 0 20px">Confirm your booking</h1>
      <div class="detail"><form class="card pad stack" data-act="pay" id="bookForm">
        <h2 style="font-size:20px">Your details</h2>
        <label class="f">Occasion<select name="occasion">${p.occasions.map(o => `<option ${o === occ ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>
        <label class="f">Names on the booking<input name="names" required maxlength="80" value="${esc(st.user.name)}"></label>
        <label class="f">Venue<input name="venue" maxlength="120" placeholder="e.g. Hockley Hall, Birmingham" required></label>
        <label class="f">Anything ${esc(first(p.name))} should know?<textarea name="note" maxlength="600" placeholder="Timings, traditional outfits, family photo list…"></textarea></label>
        <p class="err" id="bookErr" role="alert"></p>
        <button class="btn dark big wide">Continue to payment · ${gbp(k.price * .2)}</button>
      </form>
      <aside class="card side"><div class="row">${av(p.name, p.hue, 52)}<div><b style="font-size:18px">${esc(p.name)}</b><p class="mute small">${stars(p.rating)} · ${esc(p.area)}</p></div></div>
        <div class="sum"><div><span>Package</span><span>${esc(k.name)} · ${k.hours} hrs</span></div><div><span>Date</span><span>${longDate(date)}</span></div><div><span>Package price</span><span>${gbp(k.price)}</span></div>
        <div><span>Balance, due 2 weeks before</span><span>${gbp(k.price - Math.round(k.price * .2))}</span></div><div class="tot"><span>Deposit today</span><span>${gbp(k.price * .2)}</span></div></div>
        <p class="mute tiny">Your deposit is refunded in full if ${esc(first(p.name))} declines or you cancel more than 30 days before.</p></aside></div></div>`,
    actions: {
      pay(f, fd) {
        form = Object.fromEntries(fd);
        cardModal({ title: 'Pay your deposit', amount: Math.round(k.price * .2), sub: `${esc(p.name)} · ${esc(k.name)} · ${midDate(date)}`, button: `Pay ${gbp(k.price * .2)} and book`,
          async pay(card) {
            try {
              const { booking } = await api('/bookings', { body: { photographer_id: p.id, package_id: k.id, date, ...form, card } });
              closeModal(); chime(); toast('Paid and booked! Receipt sent to your email.'); go('#/bookings/' + booking.id);
            } catch (e) { if (e.status === 409) { closeModal(); $('#bookErr').textContent = e.message; } else throw e; }
          } });
      }
    }
  };
}, { roles: ['couple'] });

/* ---- bookings (couple) ---- */
function bookingRow(b, base, flash) {
  const d = parse(b.date), other = st.user.role === 'couple' ? b.photographer_name : b.names;
  return `<a class="card bk ${flash ? 'flash' : ''}" href="#${base}/${b.id}"><div class="dt"><small>${MON[d.getMonth()]}</small><b>${d.getDate()}</b></div>
   <div><h3>${esc(other)} ${tag(b.status)} ${b.unread ? `<span class="dot">${b.unread} new message${b.unread > 1 ? 's' : ''}</span>` : ''}</h3>
   <p>${esc(b.occasion)} · ${esc(b.package_name)} · ${midDate(b.date)}</p><p>${esc(b.venue) || 'Venue to confirm'}${b.status === 'pending' ? ' · requested ' + ago(b.created_at) : ''}</p></div>
   <div class="amt">${gbp(b.price)}<small>${b.hours} hrs</small></div></a>`;
}
route('/bookings', async (_p, q) => {
  const [{ bookings }, sync] = await Promise.all([api('/bookings'), api('/calendar')]), tab = q.get('tab') || 'upcoming', t = todayIso();
  const up = bookings.filter(b => ['pending', 'confirmed'].includes(b.status) && b.date >= t).sort((a, b) => a.date < b.date ? -1 : 1);
  const past = bookings.filter(b => !up.includes(b));
  const list = tab === 'past' ? past : up;
  return {
    title: 'My bookings',
    view: () => `<div class="wrap page" style="max-width:900px"><div class="page-h"><h1>My bookings</h1><a class="btn dark" href="#/search">Book a photographer</a></div>
      <div class="chips" style="margin-bottom:16px"><a class="chip" href="#/bookings" aria-pressed="${tab !== 'past'}" style="text-decoration:none">Upcoming (${up.length})</a><a class="chip" href="#/bookings?tab=past" aria-pressed="${tab === 'past'}" style="text-decoration:none">Past and cancelled (${past.length})</a></div>
      <div class="bl">${list.length ? list.map(b => bookingRow(b, '/bookings')).join('') : `<div class="empty">${tab === 'past' ? 'Nothing here yet.' : 'No upcoming bookings. <a href="#/search">Find your photographer</a>'}</div>`}</div>
      <div style="max-width:560px">${syncPanel(sync, false)}</div></div>`,
    actions: syncActions(refresh), live: () => refresh()
  };
}, { roles: ['couple'] });

async function bookingDetail(id, asPro) {
  const d = await api('/bookings/' + id), b = d.booking, msgs = d.messages, me = st.user.id, pays = d.payments || [], due = b.price - b.paid, refunded = pays.some(x => x.kind === 'refund');
  const other = asPro ? b.names : b.photographer_name, fn = esc(first(b.photographer_name)), t = todayIso();
  const canReview = !asPro && !b.reviewed && (b.status === 'completed' || (b.status === 'confirmed' && b.date <= t));
  const head = { pending: asPro ? 'New booking request' : 'Request sent', confirmed: asPro ? 'Booking confirmed' : 'You’re booked!', declined: 'Declined', cancelled: 'Cancelled', completed: 'Shoot complete' }[b.status];
  const sub = { pending: asPro ? `${esc(b.names)} paid a ${gbp(b.deposit)} deposit. Accept to lock in the date.` : `${fn} usually replies quickly. We’ll notify you the moment they do.`,
    confirmed: asPro ? 'It’s in your calendar. Message your client to plan the day.' : `${fn} confirmed. See you on the day!`, declined: asPro ? 'You declined this booking. The deposit was refunded.' : `${fn} couldn’t make this date. Your deposit has been refunded.`,
    cancelled: b.paid > 0 || refunded ? 'This booking was cancelled and everything paid was refunded.' : 'This booking was cancelled.', completed: asPro ? 'Nice work! Deliver the gallery within the promised time.' : 'We hope you love your photos.' }[b.status];
  const step = (cls, icon, title, small) => `<li class="${cls}"><i>${icon}</i><div><b>${title}</b><small>${small}</small></div></li>`;
  let rating = 0;
  const msgHtml = m => `<div class="msg ${m.sender_id === me ? 'me' : ''}">${esc(m.body)}<small>${m.sender_id === me ? 'You' : esc(first(m.sender_name))} · ${clock(m.created_at)}</small></div>`;
  return {
    title: 'Booking with ' + other,
    view: () => `<div class="wrap page"><a class="link" href="#${asPro ? '/studio' : '/bookings'}">← All bookings</a>
     <div class="detail" style="margin-top:14px"><div class="stack">
      <div class="card"><div class="status-h"><div class="ring ${b.status}"></div><div><h1>${head}</h1><p class="mute">${sub}</p></div></div>
       <ol class="tl">
        ${step('d', '✓', 'Booking requested', ago(b.created_at))}
        ${step(refunded ? 'x' : 'd', refunded ? '↺' : '✓', refunded ? `Refunded · ${gbp(pays.find(x => x.kind === 'refund').amount)}` : `Deposit paid · ${gbp(b.deposit)}`, refunded ? 'Back to the original card' : 'Held safely by Jubilee')}
        ${step(b.status === 'pending' ? 'w' : ['declined', 'cancelled'].includes(b.status) ? 'x' : 'd', b.status === 'pending' ? '' : ['declined', 'cancelled'].includes(b.status) ? '×' : '✓', b.status === 'declined' ? 'Declined' : b.status === 'cancelled' ? 'Cancelled' : 'Photographer confirms', b.status === 'pending' ? 'Waiting…' : 'Updated ' + ago(b.updated_at))}
        ${['confirmed', 'completed'].includes(b.status) ? step(due <= 0 ? 'd' : b.status === 'confirmed' ? 'w' : '', due <= 0 ? '✓' : '£', due <= 0 ? 'Paid in full' : `Balance due · ${gbp(due)}`, due <= 0 ? gbp(b.price) + ' paid' : 'Due 2 weeks before the day') : ''}
        ${step(b.status === 'completed' ? 'd' : '', b.status === 'completed' ? '✓' : '·', longDate(b.date), esc(b.venue) || 'Venue to confirm')}
       </ol></div>
      <div class="card pad"><h2 style="font-size:20px;margin-bottom:12px">Details</h2><div class="sum">
        <div><span>${asPro ? 'Client' : 'Photographer'}</span><span>${esc(other)}</span></div>${asPro ? `<div><span>Email</span><span>${esc(b.couple_email)}</span></div>` : ''}
        <div><span>Occasion</span><span>${esc(b.occasion)}</span></div><div><span>Package</span><span>${esc(b.package_name)} · ${b.hours} hrs</span></div>
        ${d.package ? `<div><span>Includes</span><span>${d.package.photos}+ photos${d.package.engagement_shoot ? ', engagement shoot' : ''}${d.package.second_shooter ? ', second shooter' : ''}${d.package.album ? ', album' : ''}</span></div>` : ''}
        ${b.note ? `<div><span>Notes</span><span>${esc(b.note)}</span></div>` : ''}
        <div><span>Paid so far</span><span>${gbp(b.paid)}</span></div>${due > 0 && !refunded ? `<div><span>Balance due</span><span>${gbp(due)}</span></div>` : ''}<div class="tot"><span>Total</span><span>${gbp(b.price)}</span></div></div>
        <div class="row" style="margin-top:16px">
          ${asPro && b.status === 'pending' ? '<button class="btn dark" data-act="set" data-a="confirm">Accept booking</button><button class="btn" data-act="set" data-a="decline">Decline</button>' : ''}
          ${asPro && b.status === 'confirmed' && b.date <= t ? '<button class="btn dark" data-act="set" data-a="complete">Mark as completed</button>' : ''}
          ${!asPro && b.status === 'confirmed' && due > 0 ? `<button class="btn acc" data-act="payBalance">Pay balance · ${gbp(due)}</button>` : ''}
          ${!asPro && ['pending', 'confirmed'].includes(b.status) ? '<button class="btn danger" data-act="cancel">Cancel booking</button>' : ''}
          ${asPro && b.status === 'confirmed' ? '<button class="btn danger" data-act="cancel">Cancel and refund</button>' : ''}
          ${['pending', 'confirmed'].includes(b.status) ? `<a class="btn" href="/api/bookings/${b.id}/ics" download>Add to calendar</a>` : ''}
          ${!asPro ? `<a class="btn" href="#/p/${b.photographer_id}">View ${fn}’s profile</a>` : ''}
        </div></div>
      ${pays.length ? `<div class="card pad"><h2 style="font-size:20px;margin-bottom:8px">Payments</h2>
        <table class="t"><tbody>${pays.map(x => `<tr><td><b>${KIND[x.kind]}</b><div class="mute tiny">${new Date(x.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · ${esc(x.card_brand)} •••• ${esc(x.card_last4)}</div></td>
        <td>${x.kind === 'refund' ? '<span class="tag t-cancelled">Refund</span>' : x.status === 'refunded' ? '<span class="tag t-cancelled">Refunded</span>' : '<span class="tag t-confirmed">Paid</span>'}</td>
        <td style="text-align:right;font-weight:800">${x.kind === 'refund' ? '−' : ''}${gbp(x.amount)}</td><td style="text-align:right"><button class="link" data-act="receipt" data-id="${x.id}">Receipt</button></td></tr>`).join('')}</tbody></table>
        <p class="mute tiny" style="margin-top:8px">${refunded ? (asPro ? 'Everything paid was refunded to the client in full.' : 'Everything you paid was refunded to your card in full.') : asPro ? (b.status === 'pending' ? `The ${gbp(b.paid)} deposit is held by Jubilee until you accept. If you decline, it’s refunded.` : `You receive ${gbp(b.paid - feeOn(b.paid))} of the ${gbp(b.paid)} paid so far, after Jubilee\u2019s 10% fee.`) : st.user.role === 'admin' ? (earns(b) ? `Of the ${gbp(b.paid)} paid so far, Jubilee keeps ${gbp(feeOn(b.paid))} (10%) and the photographer gets ${gbp(b.paid - feeOn(b.paid))}.` : `The ${gbp(b.paid)} deposit is held until the photographer accepts. Jubilee takes its 10% then.`) : 'Payments are in test mode. Receipts are emailed to you.'}</p></div>` : ''}
      ${canReview ? `<form class="card pad stack" data-act="review"><h2 style="font-size:20px">How did ${fn} do?</h2>
        <div class="stars" role="radiogroup" aria-label="Rating">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-act="star" data-n="${n}" role="radio" aria-checked="false" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}</div>
        <label class="f">Your review<textarea name="body" required minlength="5" maxlength="1000" placeholder="Tell others what it was like"></textarea></label><p class="err" id="revErr"></p><button class="btn dark">Post review</button></form>` : ''}
      ${b.reviewed && !asPro ? '<p class="mute">Thanks for leaving a review!</p>' : ''}
     </div>
     <section class="card chat" aria-label="Messages"><div class="chat-h">${asPro ? 'Message ' + esc(first(b.names)) : 'Message ' + fn}</div>
      <div class="msgs" id="msgs">${msgs.length ? msgs.map(msgHtml).join('') : `<p class="mute small" style="text-align:center;margin:auto">No messages yet. Say hello!</p>`}</div>
      ${st.user.role === 'admin' ? '' : `<form data-act="send" autocomplete="off"><input class="in" name="body" placeholder="Write a message" aria-label="Message" maxlength="2000" required><button class="btn dark">Send</button></form>`}
     </section></div></div>`,
    after() { const m = $('#msgs'); if (m) m.scrollTop = m.scrollHeight; },
    actions: {
      async set(el) { el.disabled = true; try { await api('/bookings/' + b.id, { method: 'PATCH', body: { action: el.dataset.a } }); toast({ confirm: 'Booking accepted. Your client has been notified.', decline: 'Booking declined. The deposit has been refunded.', complete: 'Marked as completed.' }[el.dataset.a]); refresh(); } catch (e) { toast(e.message); el.disabled = false; } },
      payBalance() { cardModal({ title: 'Pay your balance', amount: due, sub: `${esc(b.photographer_name)} · ${esc(b.package_name)} · ${midDate(b.date)}`,
        async pay(card) { await api(`/bookings/${b.id}/pay`, { body: { card } }); closeModal(); chime(); toast('Paid in full! Receipt sent to your email.'); refresh(); } }); },
      receipt(el) { const x = pays.find(y => y.id === Number(el.dataset.id)); if (x) receipt(b, x); },
      cancel() { modal(`<h2 style="font-size:22px">Cancel this booking?</h2><p class="mute" style="margin:8px 0 16px">${asPro ? `${esc(first(b.names))} will be told, and the ${gbp(b.paid)} they\u2019ve paid will be refunded to their card in full. ${midDate(b.date)} opens in your calendar again.` : st.user.role === 'admin' ? `Both sides will be told, and the ${gbp(b.paid)} paid will be refunded to the client\u2019s card.` : `${fn} will be told, and the ${gbp(b.paid)} you\u2019ve paid will be refunded to your card.`}</p><button class="btn dark wide" data-mact="yes">Yes, cancel booking</button><button class="btn wide" style="margin-top:8px" data-close="1">Keep booking</button>`, { async yes() { closeModal(); try { await api('/bookings/' + b.id, { method: 'PATCH', body: { action: 'cancel' } }); toast(b.paid > 0 ? `Booking cancelled and ${gbp(b.paid)} refunded.` : 'Booking cancelled.'); refresh(); } catch (e) { toast(e.message); } } }); },
      star(el) { rating = Number(el.dataset.n); document.querySelectorAll('.stars button').forEach((s, i) => { s.classList.toggle('on', i < rating); s.setAttribute('aria-checked', i + 1 === rating); }); },
      async review(f, fd) { if (!rating) return $('#revErr').textContent = 'Pick a star rating.'; try { await api(`/bookings/${b.id}/review`, { body: { rating, body: fd.get('body') } }); toast('Thanks! Your review is live.'); refresh(); } catch (e) { $('#revErr').textContent = e.message; } },
      async send(f, fd) {
        const body = String(fd.get('body') || '').trim(); if (!body) return; f.reset();
        try { const { message } = await api(`/bookings/${b.id}/messages`, { body: { body } }); if (!msgs.some(x => x.id === message.id)) { msgs.push(message); const m = $('#msgs'); if (msgs.length === 1) m.innerHTML = ''; m.insertAdjacentHTML('beforeend', msgHtml(message)); m.scrollTop = m.scrollHeight; } } catch (e) { toast(e.message); }
        f.querySelector('input').focus();
      }
    },
    live(t, data) {
      if (t === 'message' && data.booking_id === b.id) { if (msgs.some(x => x.id === data.id)) return; msgs.push(data); const m = $('#msgs'); if (msgs.length === 1) m.innerHTML = ''; m.insertAdjacentHTML('beforeend', msgHtml(data)); m.scrollTop = m.scrollHeight; api('/bookings/' + b.id).catch(() => { }); }
      if (t === 'booking' && data.id === b.id) refresh();
    }
  };
}
route('/bookings/:id', ({ id }) => bookingDetail(id, false), { roles: ['couple', 'admin'] });

/* ---- photographer studio ---- */
async function studioShell(tab, body) {
  const s = await api('/studio'), p = s.profile;
  const T = [['/studio', 'Bookings'], ['/studio/packages', 'Packages'], ['/studio/calendar', 'Calendar'], ['/studio/portfolio', 'Portfolio'], ['/studio/profile', 'Profile']];
  return { s, wrap: inner => `<div class="studio-h"><div class="wrap">${av(p.name, p.hue, 56)}<div class="grow"><h1>${esc(p.name)}</h1><p style="color:var(--on-dark-mute)">${esc(p.area)} · ${p.rating ? '★ ' + Number(p.rating).toFixed(1) + ' · ' : ''}${p.review_count} reviews</p></div>
    <a class="nbtn" href="#/p/${p.id}">View public profile</a>
    <nav class="subnav" aria-label="Studio">${T.map(([h, l]) => `<a href="#${h}" ${h === tab ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav></div></div>
    <div class="wrap page">${p.approved ? '' : '<div class="banner">Your profile is waiting for approval by the Jubilee team. You can set up your packages, calendar and portfolio in the meantime.</div>'}${inner}</div>` };
}
route('/studio', async (_p, q) => {
  const [{ s, wrap }, { bookings }] = await Promise.all([studioShell('/studio'), api('/bookings')]);
  const f = q.get('f') || 'all', flash = Number(q.get('flash')) || 0;
  const list = bookings.filter(b => f === 'all' || b.status === f).sort((a, b) => ((b.status === 'pending') - (a.status === 'pending')) || (a.date < b.date ? -1 : 1));
  return {
    title: 'Studio',
    view: () => wrap(`<div class="stats"><div><b>${s.stats.pending}</b><span>Awaiting your reply</span></div><div><b>${s.stats.confirmed}</b><span>Confirmed</span></div><div><b>${gbp(s.stats.earned)}</b><span>Earned from confirmed bookings (after 10% fee)</span></div><div><b>${s.stats.next ? shortDate(s.stats.next) : '–'}</b><span>Next shoot</span></div></div>
      <div class="chips" style="margin-bottom:14px">${[['all', 'All'], ['pending', 'New'], ['confirmed', 'Confirmed'], ['completed', 'Completed'], ['declined', 'Declined'], ['cancelled', 'Cancelled']].map(([k, l]) => `<a class="chip" style="text-decoration:none" href="#/studio${k === 'all' ? '' : '?f=' + k}" aria-pressed="${f === k}">${l}</a>`).join('')}</div>
      <div class="bl">${list.length ? list.map(b => bookingRow(b, '/studio/bookings', b.id === flash)).join('') : '<div class="empty">No bookings here yet. Make sure your packages and calendar are set up so clients can find you.</div>'}</div>`),
    actions: {},
    live: (t, d) => { if (t === 'booking') { if (d.kind === 'new') { const n = new URLSearchParams(q); n.set('flash', d.id); n.delete('f'); history.replaceState(null, '', '#/studio?' + n); } refresh(); } if (t === 'message') refresh(); }
  };
}, { roles: ['photographer'] });
route('/studio/bookings/:id', ({ id }) => bookingDetail(id, true), { roles: ['photographer'] });

route('/studio/packages', async () => {
  const [{ wrap }, { packages }] = await Promise.all([studioShell('/studio/packages'), api('/studio/packages')]);
  const card = k => `<form class="card pe ${k.active ? '' : 'off'}" data-id="${k.id}" data-act="savePkg">
    <div class="row"><input class="in grow" name="name" value="${esc(k.name)}" aria-label="Package name" style="font-weight:900;font-size:18px" maxlength="40"><label class="sw" title="Offer this package"><input type="checkbox" name="active" ${k.active ? 'checked' : ''} data-change="toggle" aria-label="Offer ${esc(k.name)}"><span></span></label></div>
    <label class="f">Price<span class="money"><input type="number" name="price" min="25" step="25" value="${k.price}" required></span></label>
    <div class="two"><label class="f">Hours<input type="number" name="hours" min="1" max="24" value="${k.hours}" required></label><label class="f">Edited photos<input type="number" name="photos" min="1" step="10" value="${k.photos}" required></label></div>
    <label class="f">Gallery delivered within (days)<input type="number" name="delivery_days" min="1" max="365" value="${k.delivery_days}"></label>
    ${[['engagement_shoot', 'Engagement shoot'], ['second_shooter', 'Second shooter'], ['album', 'Printed album']].map(([n, l]) => `<label class="ck"><input type="checkbox" name="${n}" ${k[n] ? 'checked' : ''}>${l}</label>`).join('')}
    <div class="row"><button class="btn dark grow">Save</button><button type="button" class="btn danger" data-act="delPkg" data-id="${k.id}" aria-label="Delete ${esc(k.name)}">Delete</button></div></form>`;
  const body = fd => ({ name: fd.get('name'), price: fd.get('price'), hours: fd.get('hours'), photos: fd.get('photos'), delivery_days: fd.get('delivery_days'), engagement_shoot: fd.has('engagement_shoot'), second_shooter: fd.has('second_shooter'), album: fd.has('album'), active: fd.has('active') });
  return {
    title: 'Packages',
    view: () => wrap(`<div class="page-h"><div><h1 style="font-size:30px">Your packages</h1><p class="mute">Set-price packages clients can compare and book. Switch one off to hide it.</p></div><button class="btn acc" data-act="addPkg">+ Add a package</button></div>
      <div class="pkgs">${packages.map(card).join('')}</div>`),
    actions: {
      async savePkg(f, fd) { try { const { package: k } = await api('/studio/packages/' + f.dataset.id, { method: 'PUT', body: body(fd) }); Object.assign(packages.find(x => x.id === k.id), k); toast('Saved. Clients see this straight away.'); paint(); } catch (e) { toast(e.message); } },
      async toggle(el) { const f = el.closest('form'); try { const { package: k } = await api('/studio/packages/' + f.dataset.id, { method: 'PUT', body: body(new FormData(f)) }); Object.assign(packages.find(x => x.id === k.id), k); toast(k.active ? k.name + ' is now offered.' : k.name + ' is hidden from clients.'); paint(); } catch (e) { el.checked = !el.checked; toast(e.message); } },
      async addPkg() { try { const { package: k } = await api('/studio/packages', { body: { name: 'New package', price: 500, hours: 4, photos: 200, delivery_days: 28 } }); packages.push(k); paint(); toast('Package added. Edit it and press Save.'); } catch (e) { toast(e.message); } },
      delPkg(el) { modal(`<h2 style="font-size:22px">Delete this package?</h2><p class="mute" style="margin:8px 0 16px">Existing bookings keep their details.</p><button class="btn dark wide" data-mact="yes">Delete package</button><button class="btn wide" style="margin-top:8px" data-close="1">Keep it</button>`, { async yes() { closeModal(); try { await api('/studio/packages/' + el.dataset.id, { method: 'DELETE' }); packages.splice(packages.findIndex(x => x.id === Number(el.dataset.id)), 1); paint(); } catch (e) { toast(e.message); } } }); }
    }
  };
}, { roles: ['photographer'] });

route('/studio/calendar', async () => {
  const [{ wrap }, cal, sync] = await Promise.all([studioShell('/studio/calendar'), api('/studio/calendar'), api('/calendar')]);
  const ext = new Map(cal.external.map(x => [x.date, x.summary]));
  const blocked = new Set(cal.blocked); let month = monthOf();
  const view = () => {
    const m = month, f = (new Date(m.getFullYear(), m.getMonth(), 1).getDay() + 6) % 7, n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), t = todayIso();
    let cells = '<i></i>'.repeat(f);
    for (let d = 1; d <= n; d++) {
      const k = iso(new Date(m.getFullYear(), m.getMonth(), d)), here = cal.bookings.filter(b => b.date === k), past = k <= t, bl = blocked.has(k), ex = ext.get(k);
      cells += `<button class="${past ? 'past' : ''} ${bl ? 'blk' : ''} ${ex && !here.length ? 'ext' : ''}" ${past ? 'disabled' : ''} data-act="${here.length ? 'openB' : ex ? 'extInfo' : 'block'}" data-date="${k}" data-id="${here[0] ? here[0].id : ''}" aria-label="${d} ${MON[m.getMonth()]}${here.length ? ', booking with ' + esc(here[0].names) : ex ? ', busy in your calendar' : bl ? ', blocked' : ', free'}">${d}${here.map(b => `<em class="e-${b.status}">${esc(b.names)}</em>`).join('')}${ex && !here.length ? `<em class="e-ext">${esc(ex)}</em>` : ''}</button>`;
    }
    return wrap(`<div class="page-h"><div><h1 style="font-size:30px">Availability</h1><p class="mute">Tap a free day to block it. Clients can only book open days.</p></div>
      <div class="row"><button class="btn" data-act="mv" data-d="-1" aria-label="Previous month">‹</button><b style="min-width:150px;text-align:center;font-size:18px">${m.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</b><button class="btn" data-act="mv" data-d="1" aria-label="Next month">›</button></div></div>
      <div class="card pad"><div class="mcal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('')}${cells}</div>
      <div class="leg"><span><i style="background:var(--ok)"></i>Confirmed</span><span><i style="background:var(--acc)"></i>Awaiting reply</span><span><i style="background:repeating-linear-gradient(135deg,var(--line) 0 3px,var(--card) 3px 6px);border:1px solid var(--line)"></i>Blocked</span><span><i style="background:#3f8fa3"></i>Busy in your own calendar</span></div></div>
      ${syncPanel(sync, true)}`);
  };
  return {
    title: 'Calendar', view,
    actions: {
      mv: el => { month = moveMonth(month, Number(el.dataset.d)); paint(); },
      openB: el => go('#/studio/bookings/' + el.dataset.id),
      extInfo: el => toast(`Busy in your own calendar: ${ext.get(el.dataset.date)}. Change it there to open the day.`),
      ...syncActions(refresh),
      async block(el) { const k = el.dataset.date; try { const r = await api('/studio/blocked', { body: { date: k } }); r.blocked ? blocked.add(k) : blocked.delete(k); paint(); } catch (e) { toast(e.message); } }
    },
    live: t => { if (t === 'booking') api('/studio/calendar').then(c => { cal.bookings = c.bookings; paint(); }).catch(() => { }); }
  };
}, { roles: ['photographer'] });

function shrink(file) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const s = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', .86)); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('That file isn’t an image we can read.')); };
    img.src = url;
  });
}
route('/studio/portfolio', async () => {
  const { s, wrap } = await studioShell('/studio/portfolio'); const p = s.profile; let busy = '';
  async function upload(files) {
    files = [...files].filter(f => /^image\//.test(f.type)).slice(0, 12);
    for (const [i, f] of files.entries()) {
      busy = `Uploading ${i + 1} of ${files.length}…`; paint();
      try { const tags = (await analyzeImage(f).catch(() => ({ styles: [] }))).styles; const { photo } = await api('/studio/photos', { body: { data: await shrink(f), styles: tags } }); p.photos.push(photo); } catch (e) { toast(e.message); break; }
    }
    busy = ''; paint(); if (files.length) toast('Portfolio updated.');
  }
  return {
    title: 'Portfolio',
    view: () => wrap(`<div class="page-h"><div><h1 style="font-size:30px">Portfolio</h1><p class="mute">Your first three photos show on your card in search. Up to 24 photos.</p></div></div>
      <label class="drop" id="drop"><b style="font-size:18px">Drop photos here</b><span class="mute">JPEG, PNG or WebP. We resize them for fast loading.</span><span class="btn dark">Choose photos</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple data-change="files"><span class="mute small" aria-live="polite">${busy}</span></label>
      <p class="mute small" style="margin-bottom:10px">Vibe Match tags each photo by its light and colour. Tap a tag to fix it.</p><div class="pgrid">${p.photos.length ? p.photos.map((x, i) => `<div><figure><img src="${esc(x.url)}" alt="Portfolio photo ${i + 1}"><button data-act="rm" data-id="${x.id}">Remove</button></figure><div class="stags" style="padding:8px 0 0">${STYLES.map(st => `<button class="stag ${x.styles.includes(st.key) ? 'hit' : ''}" style="cursor:pointer;${x.styles.includes(st.key) ? '' : 'opacity:.55'}" data-act="tag" data-id="${x.id}" data-k="${st.key}" aria-pressed="${x.styles.includes(st.key)}">${esc(st.name)}</button>`).join('')}</div></div>`).join('')
        : [0, 1, 2, 3].map(i => `<figure>${scene(p.hue, (p.id + i * 2) % 5)}</figure>`).join('') + '<p class="mute small" style="grid-column:1/-1">These illustrations show until you upload real photos.</p>'}</div>`),
    after() {
      const d = $('#drop'); if (!d) return;
      ['dragenter', 'dragover'].forEach(t => d.addEventListener(t, e => { e.preventDefault(); d.classList.add('over'); }));
      ['dragleave', 'drop'].forEach(t => d.addEventListener(t, e => { e.preventDefault(); d.classList.remove('over'); }));
      d.addEventListener('drop', e => upload(e.dataTransfer.files));
    },
    actions: {
      files: el => upload(el.files),
      async tag(el) { const x = p.photos.find(y => y.id === Number(el.dataset.id)); const set = new Set(x.styles); set.has(el.dataset.k) ? set.delete(el.dataset.k) : set.add(el.dataset.k); if (set.size > 3) return toast('Up to 3 tags per photo.'); try { x.styles = (await api('/studio/photos/' + x.id, { method: 'PATCH', body: { styles: [...set] } })).styles; paint(); } catch (e) { toast(e.message); } },
      async rm(el) { try { await api('/studio/photos/' + el.dataset.id, { method: 'DELETE' }); p.photos = p.photos.filter(x => x.id !== Number(el.dataset.id)); paint(); } catch (e) { toast(e.message); } }
    }
  };
}, { roles: ['photographer'] });

route('/studio/profile', async () => {
  const { s, wrap } = await studioShell('/studio/profile'); const p = s.profile;
  return {
    title: 'Profile',
    view: () => wrap(`<form class="card pad stack" style="max-width:720px" data-act="save"><h1 style="font-size:30px">Your public profile</h1>
      <label class="f">Area of Birmingham<input name="area" list="areas" value="${esc(p.area)}" required maxlength="60"><datalist id="areas">${AREAS.map(a => `<option>${a}</option>`).join('')}</datalist></label>
      <label class="f">About you and your style<textarea name="bio" maxlength="600" rows="4">${esc(p.bio)}</textarea></label>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><label class="f">Years of experience<input type="number" name="years" min="0" max="60" value="${p.years}"></label>
      <label class="f">Usual reply time<select name="reply_time">${['30 min', '1 hr', '2 hrs', '4 hrs', '1 day'].map(r => `<option ${r === p.reply_time ? 'selected' : ''}>${r}</option>`).join('')}</select></label></div>
      <fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:700;font-size:14px;margin-bottom:6px">Occasions you photograph</legend><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:4px 16px">${OCC.map(o => `<label class="ck"><input type="checkbox" name="occasions" value="${esc(o)}" ${p.occasions.includes(o) ? 'checked' : ''}>${esc(o)}</label>`).join('')}</div></fieldset>
      <fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:700;font-size:14px;margin-bottom:2px">Your photography style (up to 4)</legend><p class="mute tiny" style="margin-bottom:8px">Vibe Match uses these to match you with clients. Pick your signature style first.</p>
        <div class="styles" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px">${STYLES.map(x => `<label class="sc" style="cursor:pointer" aria-pressed="${p.styles.includes(x.key)}"><div class="art" style="height:80px">${styleArt(x.key, 240, 120)}</div><div class="tx row" style="gap:8px"><input type="checkbox" name="styles" value="${x.key}" ${p.styles.includes(x.key) ? 'checked' : ''} data-change="styleBox" style="width:18px;height:18px;accent-color:var(--ok)"><b style="font-size:14px">${esc(x.name)}</b></div></label>`).join('')}</div>
        <label class="f" style="margin-top:12px;max-width:320px">Signature style<select name="signature">${p.styles.map(k => `<option value="${k}">${esc(styleName(k))}</option>`).join('')}${STYLES.filter(x => !p.styles.includes(x.key)).map(x => `<option value="${x.key}">${esc(x.name)}</option>`).join('')}</select></label></fieldset>
      <p class="err" id="perr"></p><div class="row"><button class="btn dark">Save profile</button><a class="btn" href="#/p/${p.id}">Preview</a></div></form>`),
    actions: {
      styleBox(el) { const boxes = [...document.querySelectorAll('input[name=styles]:checked')]; if (boxes.length > 4) { el.checked = false; toast('Pick up to 4 styles.'); } el.closest('.sc').setAttribute('aria-pressed', el.checked); },
      async save(f, fd) { const styles = fd.getAll('styles'), sig = styles.includes(fd.get('signature')) ? fd.get('signature') : styles[0]; try { await api('/studio/profile', { method: 'PUT', body: { area: fd.get('area'), bio: fd.get('bio'), years: fd.get('years'), reply_time: fd.get('reply_time'), occasions: fd.getAll('occasions'), styles, signature: sig } }); toast('Profile saved.'); refresh(); } catch (e) { $('#perr').textContent = e.message; } } }
  };
}, { roles: ['photographer'] });

/* ---- admin ---- */
route('/admin', async (_p, q) => {
  const d = await api('/admin'), tab = q.get('tab') || 'overview', s = d.stats;
  const waiting = d.photographers.filter(p => !p.approved);
  const T = [['overview', 'Overview'], ['photographers', 'Photographers'], ['bookings', 'Bookings'], ['payments', 'Payments'], ['emails', 'Emails'], ['users', 'Users']];
  const proRow = p => `<tr><td><div class="row">${av(p.name, p.hue, 36)}<div><b>${esc(p.name)}</b><div class="mute tiny">${esc(p.email)}</div></div></div></td><td>${esc(p.area)}</td><td>${p.rating ? '★ ' + p.rating : '–'}</td><td>${p.from_price ? gbp(p.from_price) : '–'}</td>
    <td>${p.approved ? '<span class="tag t-confirmed">Live</span>' : '<span class="tag t-pending">Awaiting approval</span>'}</td><td style="text-align:right"><button class="btn" data-act="approve" data-id="${p.id}" data-v="${p.approved ? 0 : 1}">${p.approved ? 'Hide' : 'Approve'}</button> <a class="btn" href="#/p/${p.id}">View</a></td></tr>`;
  const bRow = b => `<tr><td>#${b.id}</td><td>${esc(b.names)}</td><td>${esc(b.photographer_name)}</td><td>${esc(b.occasion)} · ${esc(b.package_name)}</td><td>${midDate(b.date)}</td><td><span class="ml">Price </span>${gbp(b.price)}</td><td><span class="ml">Paid </span>${gbp(b.paid)}</td><td><span class="ml">Photographer gets </span>${earns(b) ? gbp(b.paid - feeOn(b.paid)) : '–'}</td><td><span class="ml">Jubilee 10% </span><b>${earns(b) ? gbp(feeOn(b.paid)) : '–'}</b></td><td>${tag(b.status)}</td><td><a class="link" href="#/bookings/${b.id}">Open</a></td></tr>`;
  const table = (head, rows) => `<div class="card scroll"><table class="t stk"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  return {
    title: 'Admin',
    view: () => `<div class="studio-h"><div class="wrap"><div class="grow"><h1>Jubilee admin</h1><p style="color:var(--on-dark-mute)">Everything happening on the platform</p></div>
      <nav class="subnav" aria-label="Admin">${T.map(([k, l]) => `<a href="#/admin${k === 'overview' ? '' : '?tab=' + k}" ${tab === k ? 'aria-current="page"' : ''}>${l}${k === 'photographers' && waiting.length ? ` <span class="dot">${waiting.length}</span>` : ''}</a>`).join('')}</nav></div></div>
      <div class="wrap page">
      ${tab === 'overview' ? `<div class="stats"><div><b>${gbp(s.gmv)}</b><span>Total booked value</span></div><div><b>${gbp(s.commission)}</b><span>Jubilee’s 10% from confirmed bookings</span></div><div><b>${gbp(s.collected)}</b><span>Payments collected (net of refunds)</span></div><div><b>${s.bookings} · ${s.couples} · ${s.photographers}</b><span>Bookings · clients · photographers</span></div></div>
        <h2 class="sec" style="margin-top:0">Waiting for approval</h2>${waiting.length ? table(['Photographer', 'Area', 'Rating', 'From', 'Status', ''], waiting.map(proRow).join('')) : '<p class="mute">Nobody waiting.</p>'}
        <h2 class="sec">Latest bookings</h2>${table(['#', 'Client', 'Photographer', 'Package', 'Date', 'Price', 'Paid so far', 'Photographer gets', 'Jubilee 10%', 'Status', ''], d.bookings.slice(0, 8).map(bRow).join(''))}` : ''}
      ${tab === 'photographers' ? table(['Photographer', 'Area', 'Rating', 'From', 'Status', ''], d.photographers.map(proRow).join('')) : ''}
      ${tab === 'bookings' ? table(['#', 'Client', 'Photographer', 'Package', 'Date', 'Price', 'Paid so far', 'Photographer gets', 'Jubilee 10%', 'Status', ''], d.bookings.map(bRow).join('')) : ''}
      ${tab === 'payments' ? table(['Reference', 'Type', 'Booking', 'Card', 'Amount', 'Status', 'When'], d.payments.map(x => `<tr><td><b>${esc(x.reference)}</b></td><td>${KIND[x.kind]}</td><td><a class="link" href="#/bookings/${x.booking_id}">${esc(x.names)} → ${esc(x.photographer_name)}</a></td><td>${esc(x.card_brand)} •••• ${esc(x.card_last4)}</td><td style="font-weight:800">${x.kind === 'refund' ? '−' : ''}${gbp(x.amount)}</td><td>${x.kind === 'refund' ? '<span class="tag t-cancelled">Refund</span>' : x.status === 'refunded' ? '<span class="tag t-cancelled">Refunded</span>' : '<span class="tag t-confirmed">Paid</span>'}</td><td>${ago(x.created_at)}</td></tr>`).join('')) : ''}
      ${tab === 'emails' ? `<p class="banner">${d.smtp ? 'Emails are being sent for real through your SMTP settings.' : 'No email server is set up, so emails are saved here only (demo mode). Add SMTP settings to .env to send them for real.'}</p>` + table(['To', 'Subject', 'Status', 'When', ''], d.emails.map(x => `<tr><td>${esc(x.to_email)}</td><td><b>${esc(x.subject)}</b></td><td><span class="tag ${x.status === 'sent' ? 't-confirmed' : x.status === 'failed' ? 't-declined' : 't-pending'}">${esc(x.status)}</span>${x.error ? `<div class="tiny" style="color:var(--bad)">${esc(x.error)}</div>` : ''}</td><td>${ago(x.created_at)}</td><td><button class="link" data-act="viewEmail" data-id="${x.id}">View</button></td></tr>`).join('')) : ''}
      ${tab === 'users' ? table(['Name', 'Email', 'Role', 'Joined'], d.users.map(u => `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.email)}</td><td>${esc(accountLabel(u).replace(' account', ''))}</td><td>${new Date(u.created_at).toLocaleDateString('en-GB')}</td></tr>`).join('')) : ''}
      </div>`,
    actions: { viewEmail: el => showEmail(el.dataset.id), async approve(el) { try { await api('/admin/photographers/' + el.dataset.id, { method: 'PATCH', body: { approved: el.dataset.v === '1' } }); toast(el.dataset.v === '1' ? 'Approved. They’re now live.' : 'Hidden from search.'); refresh(); } catch (e) { toast(e.message); } } },
    live: () => refresh()
  };
}, { roles: ['admin'] });

/* ---- email inbox (demo) ---- */
async function showEmail(id) {
  try {
    const { email } = await api('/emails/' + id);
    modal(`<div class="stack"><div><b style="font-size:18px">${esc(email.subject)}</b><p class="mute tiny">To ${esc(email.to_email)} · ${new Date(email.created_at).toLocaleString('en-GB')}</p></div><iframe id="mailFrame" title="Email preview" sandbox="allow-popups allow-popups-to-escape-sandbox" style="width:100%;height:60vh;border:1px solid var(--line);border-radius:14px;background:#f5f5f8"></iframe><button class="btn wide" data-close="1">Close</button></div>`);
    $('.dialog').style.width = 'min(680px,100%)';
    $('#mailFrame').srcdoc = email.html.replace('<head>', '<head><base target="_blank">').replace('<body', '<head><base target="_blank"></head><body');
  } catch (e) { toast(e.message); }
}
route('/inbox', async (_p, q) => {
  const all = st.user.role === 'admin' && q.get('all') === '1';
  const d = await api('/emails' + (all ? '?all=1' : '')); let sel = Number(q.get('id')) || (d.emails[0] && d.emails[0].id);
  let current = sel ? (await api('/emails/' + sel).catch(() => ({}))).email : null;
  return {
    title: 'Email inbox',
    view: () => `<div class="wrap page"><div class="page-h"><div><h1>Email inbox</h1><p class="mute">${d.smtp ? 'Copies of the emails Jubilee has sent you.' : `Demo inbox: no email server is set up, so emails to ${esc(st.user.email)} are shown here instead of being sent.`}</p></div>${st.user.role === 'admin' ? `<a class="btn" href="#/inbox${all ? '' : '?all=1'}">${all ? 'Only mine' : 'Everyone\u2019s emails'}</a>` : ''}</div>
      ${d.emails.length ? `<div class="inbox"><div class="card" style="overflow:hidden">${d.emails.map(e => `<a href="#/inbox?${all ? 'all=1&' : ''}id=${e.id}" class="notif ${e.id === sel ? 'unread' : ''}" style="display:block;padding:14px 16px;text-decoration:none"><b style="display:block">${esc(e.subject)}</b><small>${all ? esc(e.to_email) + ' · ' : ''}${ago(e.created_at)}</small></a>`).join('')}</div>
        <div class="card" style="overflow:hidden">${current ? `<div class="pad" style="border-bottom:1px solid var(--line)"><b style="font-size:18px">${esc(current.subject)}</b><p class="mute tiny">From Jubilee · to ${esc(current.to_email)} · ${new Date(current.created_at).toLocaleString('en-GB')}</p></div><iframe id="mailFrame" title="Email" sandbox="allow-popups allow-popups-to-escape-sandbox" style="width:100%;height:70vh;border:0;display:block;background:#f5f5f8"></iframe>` : ''}</div></div>`
        : '<div class="empty">No emails yet. Book, message or get a booking and they\u2019ll show up here.</div>'}</div>`,
    after() { const f = $('#mailFrame'); if (f && current) f.srcdoc = current.html.replace('<body', '<head><base target="_blank"></head><body'); },
    actions: {},
    live: t => { if (t !== 'changed') setTimeout(refresh, 300); }
  };
}, { roles: ['couple', 'photographer', 'admin'] });

/* ---- auth ---- */
const DEMO = [['chiamaka@jubilee.test', 'Client: Chiamaka & Kwame'], ['amara@jubilee.test', 'Photographer: Amara'], ['admin@jubilee.test', 'Admin']];
async function afterLogin(user, next) {
  st.user = user; connect(); loadUnread();
  go(next && next.startsWith('#/') ? next : user.role === 'photographer' ? '#/studio' : user.role === 'admin' ? '#/admin' : '#/search');
  toast('Welcome' + (next ? ' back' : '') + ', ' + first(user.name) + '!');
}
const authArt = `<div class="auth-art"><div><p class="eyebrow">Jubilee</p><h2>Your day, <em>beautifully</em> remembered.</h2><p style="color:var(--on-dark-mute);margin-top:14px;max-width:380px">Compare photographers, book in minutes and keep every detail in one place.</p></div></div>`;
route('/login', async (_p, q) => {
  if (st.user) return { view: () => '', after: () => go('#/'), actions: {} };
  const next = q.get('next') || '';
  return {
    title: 'Log in',
    view: () => `<div class="auth">${authArt}<div class="auth-form"><form data-act="login" class="card pad" style="padding:28px">
      <h1>Welcome back</h1><p class="mute">Log in to book, message and manage your bookings.</p>
      <label class="f">Email<input type="email" name="email" autocomplete="email" required></label>
      <label class="f">Password<input type="password" name="password" autocomplete="current-password" required minlength="8"></label>
      <a class="small" href="#/forgot" style="justify-self:end;margin-top:-6px">Forgot password?</a>
      <p class="err" id="aerr" role="alert"></p><button class="btn dark big wide">Log in</button>
      <p class="small">New to Jubilee? <a href="#/signup${next ? '?next=' + encodeURIComponent(next) : ''}">Create an account</a></p>
      <div class="demo"><b class="small">Try a demo account</b><p class="mute tiny">Password for all demo accounts: jubilee123</p>${DEMO.map(([e, l]) => `<button type="button" class="btn" data-act="demo" data-e="${e}">${l}</button>`).join('')}</div>
    </form></div></div>`,
    actions: {
      async login(f, fd) { try { const { user } = await api('/auth/login', { body: Object.fromEntries(fd) }); afterLogin(user, next); } catch (e) { $('#aerr').textContent = e.message; } },
      async demo(el) { try { const { user } = await api('/auth/login', { body: { email: el.dataset.e, password: 'jubilee123' } }); afterLogin(user, next); } catch (e) { $('#aerr').textContent = e.message; } }
    }
  };
});
const PARTY = [['individual', 'Just me', 'e.g. Chiamaka Okafor'], ['couple', 'Us as a couple', 'e.g. Chiamaka & Kwame'], ['family', 'Our family', 'e.g. The Okafor family']];
const accountLabel = u => u.role === 'couple' ? ({ individual: 'Individual', couple: 'Couple', family: 'Family' }[u.party] || 'Individual') + ' account' : u.role === 'photographer' ? 'Photographer account' : 'Admin account';
const partyPicker = cur => `<fieldset class="f party"><legend>Who is the account for?</legend><div class="seg" role="radiogroup">${PARTY.map(([k, l]) => `<label><input type="radio" name="party" value="${k}" ${cur === k ? 'checked' : ''} data-change="party">${l}</label>`).join('')}</div></fieldset>`;
route('/signup', async (_p, q) => {
  if (st.user) return { view: () => '', after: () => go('#/'), actions: {} };
  const next = q.get('next') || '', role = q.get('role') === 'photographer' ? 'photographer' : 'couple';
  return {
    title: 'Sign up',
    view: () => `<div class="auth">${authArt}<div class="auth-form"><form data-act="signup" class="card pad" style="padding:28px">
      <h1>Create your account</h1>
      <div class="roles" role="radiogroup" aria-label="Account type"><label><input type="radio" name="role" value="couple" ${role === 'couple' ? 'checked' : ''} data-change="role">I’m booking<span>Individuals, couples and families</span></label><label><input type="radio" name="role" value="photographer" ${role === 'photographer' ? 'checked' : ''} data-change="role">I’m a photographer<span>Get bookings</span></label></div>
      ${role === 'couple' ? partyPicker('individual') : ''}
      <label class="f">${role === 'photographer' ? 'Your name or business name' : 'Name to show on your account'}<input name="name" required maxlength="60" placeholder="${role === 'photographer' ? 'e.g. Amara Okafor Photography' : PARTY[0][2]}" autocomplete="name"></label>
      ${role === 'photographer' ? `<label class="f">Area you’re based in<input name="area" list="areas2" required placeholder="e.g. Digbeth"><datalist id="areas2">${AREAS.map(a => `<option>${a}</option>`).join('')}</datalist></label>` : ''}
      <label class="f">Email<input type="email" name="email" autocomplete="email" required></label>
      <label class="f">Password<input type="password" name="password" autocomplete="new-password" required minlength="8" placeholder="At least 8 characters"></label>
      <p class="err" id="aerr" role="alert"></p><button class="btn dark big wide">Create account</button>
      ${role === 'photographer' ? '<p class="mute tiny">New photographer profiles are checked by the Jubilee team before they go live.</p>' : ''}
      <p class="small">Already have an account? <a href="#/login${next ? '?next=' + encodeURIComponent(next) : ''}">Log in</a></p></form></div></div>`,
    actions: {
      role: el => go('#/signup?role=' + el.value + (next ? '&next=' + encodeURIComponent(next) : '')),
      party: el => { const p = PARTY.find(x => x[0] === el.value); el.form.elements.name.placeholder = p ? p[2] : ''; },
      async signup(f, fd) { try { const { user } = await api('/auth/register', { body: Object.fromEntries(fd) }); afterLogin(user, role === 'couple' ? next : '#/studio/packages'); } catch (e) { $('#aerr').textContent = e.message; } }
    }
  };
});

route('/forgot', async () => ({
  title: 'Reset password',
  view: () => `<div class="auth">${authArt}<div class="auth-form"><form data-act="send" class="card pad" style="padding:28px">
    <h1>Forgot your password?</h1><p class="mute">Enter your email and we\u2019ll send you a link to choose a new one.</p>
    <label class="f">Email<input type="email" name="email" autocomplete="email" required></label>
    <div id="fmsg" role="status"></div><button class="btn dark big wide">Send reset link</button><p class="small"><a href="#/login">Back to log in</a></p></form></div></div>`,
  actions: { async send(f, fd) {
    try { const r = await api('/auth/forgot', { body: { email: fd.get('email') } });
      $('#fmsg').innerHTML = `<p class="banner" style="margin:0">If there\u2019s an account for that email, a reset link is on its way.${r.demoLink ? `<br><b>Demo mode</b> (no email server): <a href="${esc(r.demoLink)}">open the reset link</a>` : ''}</p>`;
    } catch (e) { $('#fmsg').innerHTML = `<p class="err">${esc(e.message)}</p>`; } } }
}));
route('/reset', async (_p, q) => ({
  title: 'Choose a new password',
  view: () => `<div class="auth">${authArt}<div class="auth-form"><form data-act="reset" class="card pad" style="padding:28px">
    <h1>Choose a new password</h1><label class="f">New password<input type="password" name="password" required minlength="8" autocomplete="new-password" placeholder="At least 8 characters"></label>
    <p class="err" id="rerr" role="alert"></p><button class="btn dark big wide">Save and log in</button></form></div></div>`,
  actions: { async reset(f, fd) { try { const { user } = await api('/auth/reset', { body: { token: q.get('token'), password: fd.get('password') } }); st.user = null; afterLogin(user, ''); toast('Password changed.'); } catch (e) { $('#rerr').textContent = e.message; } } }
}));

/* ---- settings ---- */
route('/settings', async () => {
  const ACC = [['violet', '#6d4aff'], ['blue', '#2563eb'], ['teal', '#0f9d8a'], ['coral', '#f2545b'], ['mono', '#111114']];
  const u = st.user;
  return {
    title: 'Settings',
    view: () => { const t = getTheme(); return `<div class="wrap page" style="max-width:760px"><h1 style="font-size:36px;font-weight:900;margin-bottom:20px">Settings</h1>
      <section class="card pad stack"><h2 style="font-size:20px">Appearance</h2>
        <div><p class="small" style="font-weight:700;margin-bottom:6px">Theme</p><div class="seg" role="group" aria-label="Theme">${[['system', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']].map(([k, l]) => `<button data-act="mode" data-v="${k}" aria-pressed="${(t.mode || 'system') === k}">${l}</button>`).join('')}</div></div>
        <div><p class="small" style="font-weight:700;margin-bottom:6px">Accent colour</p><div class="swatches" role="group" aria-label="Accent colour">${ACC.map(([k, c]) => `<button data-act="accent" data-v="${k}" style="background:${c}" aria-pressed="${(t.accent || 'violet') === k}" aria-label="${k}"></button>`).join('')}</div></div>
      </section>
      ${u ? `<form class="card pad stack" style="margin-top:16px" data-act="saveMe"><h2 style="font-size:20px">Account</h2>
        ${u.role === 'couple' ? partyPicker(u.party || 'individual') : ''}
        <label class="f">Name<input name="name" value="${esc(u.name)}" required maxlength="60"></label>
        <label class="f">Phone (optional)<input name="phone" value="${esc(u.phone)}" maxlength="30" autocomplete="tel"></label>
        <label class="row" style="justify-content:space-between;font-weight:700"><span>Email me about bookings and messages<span class="mute tiny" style="display:block;font-weight:500">Receipts and password resets are always sent. <a href="#/inbox">Open inbox</a></span></span><span class="sw"><input type="checkbox" name="email_notifications" ${u.email_notifications ? 'checked' : ''}><span></span></span></label>
        <p class="mute small">Email: ${esc(u.email)} · ${accountLabel(u)}</p><button class="btn dark" style="justify-self:start">Save</button></form>
      <form class="card pad stack" style="margin-top:16px" data-act="pw"><h2 style="font-size:20px">Change password</h2>
        <label class="f">Current password<input type="password" name="current" required autocomplete="current-password"></label>
        <label class="f">New password<input type="password" name="next" required minlength="8" autocomplete="new-password"></label><p class="err" id="pwerr"></p>
        <button class="btn" style="justify-self:start">Update password</button></form>
      <button class="btn danger" style="margin-top:16px" data-act="logout">Log out</button>`
        : `<p style="margin-top:16px"><a class="btn dark" href="#/login">Log in</a> <a class="btn" href="#/signup">Create account</a></p>`}</div>`; },
    actions: {
      party: () => {},
      mode: el => { setTheme({ mode: el.dataset.v }); paint(); paintNav(); },
      accent: el => { setTheme({ accent: el.dataset.v }); paint(); },
      async saveMe(f, fd) { try { const { user } = await api('/me', { method: 'PATCH', body: { ...Object.fromEntries(fd), email_notifications: fd.has('email_notifications') } }); st.user = user; paintNav(); toast('Saved.'); } catch (e) { toast(e.message); } },
      async pw(f, fd) { try { await api('/me/password', { body: Object.fromEntries(fd) }); f.reset(); toast('Password updated.'); $('#pwerr').textContent = ''; } catch (e) { $('#pwerr').textContent = e.message; } }
    }
  };
});

/* ================= start ================= */
async function loadUnread() { try { st.unread = (await api('/notifications')).unread; paintNav(); } catch (e) { } }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintNav);
(async () => {
  try { const m = await api('/meta'); OCC = m.occasions; STYLES = m.styles; } catch (e) { }
  try { st.user = (await api('/me')).user; } catch (e) { }
  if (st.user) { connect(); loadUnread(); }
  render();
})();
})();
