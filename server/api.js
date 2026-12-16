// All JSON endpoints live under /api.
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { db, one, all, run, tx, DATA_DIR } = require('./db');
const { hashPassword, checkPassword, createSession, endSession, requireUser, requireRole } = require('./auth');
const { checkCard, charge, refundBooking, paymentsFor, paidSoFar, FEE_RATE } = require('./payments');
const { T, sendEmail, smtpOn, link } = require('./mailer');

const api = express.Router();
const UPLOADS = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });

const OCCASIONS = require('./occasions');
const STYLES = require('./styles');
const STYLE_KEYS = STYLES.map(x => x.key);
const cal = require('./calsync');
const today = () => new Date().toISOString().slice(0, 10);
const nice = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const int = (v, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null; };
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const gbp = n => '£' + Math.round(Number(n) || 0).toLocaleString('en-GB');

/* ---------------- live updates (Server-Sent Events) ---------------- */
const streams = new Map(); // userId -> Set(res)
function push(userId, type, data = {}) {
  for (const res of streams.get(userId) || []) res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
}
function notify(userId, text, link) {
  run('INSERT INTO notifications (user_id,text,link,created_at) VALUES (?,?,?,?)', userId, text, link, Date.now());
  push(userId, 'notification', { text, link });
}
const pushAdmins = (type, data) => all("SELECT id FROM users WHERE role='admin'").forEach(a => push(a.id, type, data));

api.get('/events', requireUser, (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  res.write('event: hello\ndata: {}\n\n');
  const set = streams.get(req.user.id) || new Set();
  set.add(res); streams.set(req.user.id, set);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); set.delete(res); });
});

/* ---------------- shared lists ---------------- */
api.get('/meta', (req, res) => res.json({ occasions: OCCASIONS, styles: STYLES }));

/* ---------------- accounts ---------------- */
// Who a booking account is for. Older accounts have no value saved, so make a fair guess from the name.
const PARTIES = ['individual', 'couple', 'family'];
const partyOf = u => u.role !== 'couple' ? '' : PARTIES.includes(u.party) ? u.party : /famil/i.test(u.name) ? 'family' : /&| and /i.test(u.name) ? 'couple' : 'individual';
const publicUser = u => u && ({ id: u.id, name: u.name, email: u.email, role: u.role, party: partyOf(u), phone: u.phone || '', email_notifications: u.email_notifications ?? 1 });

api.post('/auth/register', (req, res) => {
  const name = str(req.body.name, 60), email = str(req.body.email, 120).toLowerCase(), password = String(req.body.password || '');
  const role = req.body.role === 'photographer' ? 'photographer' : 'couple';
  const party = role === 'couple' ? (PARTIES.includes(req.body.party) ? req.body.party : 'individual') : '';
  if (name.length < 2) return bad(res, 'Please enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return bad(res, 'Please enter a valid email address.');
  if (password.length < 8) return bad(res, 'Passwords need at least 8 characters.');
  if (one('SELECT id FROM users WHERE email = ?', email)) return bad(res, 'An account with that email already exists. Try logging in.', 409);
  const { hash, salt } = hashPassword(password);
  const id = tx(() => {
    const id = Number(run('INSERT INTO users (email,pass_hash,salt,name,role,party,created_at) VALUES (?,?,?,?,?,?,?)', email, hash, salt, name, role, party, Date.now()).lastInsertRowid);
    if (role === 'photographer') {
      const area = str(req.body.area, 60) || 'Birmingham';
      run(`INSERT INTO photographers (user_id,area,bio,hue,map_x,map_y) VALUES (?,?,?,?,?,?)`, id, area, '', crypto.randomInt(0, 360), crypto.randomInt(40, 280), crypto.randomInt(20, 130));
      run('INSERT INTO photographer_occasions VALUES (?,?)', id, 'Wedding');
      [['Basic', 300, 2, 100, 0, 0, 0, 21], ['Standard', 650, 6, 350, 1, 0, 0, 28], ['Full Day', 1100, 10, 600, 1, 1, 1, 35]]
        .forEach((p, k) => run(`INSERT INTO packages (photographer_id,name,price,hours,photos,engagement_shoot,second_shooter,album,delivery_days,sort) VALUES (?,?,?,?,?,?,?,?,?,?)`, id, ...p, k));
    }
    return id;
  });
  if (role === 'photographer') { pushAdmins('changed', {}); all("SELECT id FROM users WHERE role='admin'").forEach(a => notify(a.id, `${name} signed up as a photographer and needs approval`, '#/admin')); }
  sendEmail(id, 'welcome', T.welcome({ name, role }), { essential: true });
  createSession(res, id);
  res.status(201).json({ user: publicUser(one('SELECT * FROM users WHERE id = ?', id)) });
});

// Simple in-memory rate limits (per server process) to slow down password guessing and email spam.
const WINDOW = 15 * 60 * 1000, hits = new Map(); // key -> { n, until }
const tooMany = (key, max) => { const h = hits.get(key); return !!h && h.until > Date.now() && h.n >= max; };
const hit = key => { const h = hits.get(key); if (h && h.until > Date.now()) h.n++; else hits.set(key, { n: 1, until: Date.now() + WINDOW }); };
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (h.until <= now) hits.delete(k); }, WINDOW).unref();
const SLOW_DOWN = 'Too many attempts. Please wait 15 minutes and try again.';

api.post('/auth/login', (req, res) => {
  const email = str(req.body.email, 120).toLowerCase(), ipKey = 'login-ip:' + req.ip, emailKey = 'login-email:' + email;
  if (tooMany(ipKey, 30) || tooMany(emailKey, 8)) return bad(res, SLOW_DOWN, 429);
  const user = one('SELECT * FROM users WHERE email = ?', email);
  if (!user || !checkPassword(String(req.body.password || ''), user)) { hit(ipKey); hit(emailKey); return bad(res, 'That email and password don’t match.', 401); }
  hits.delete(emailKey);
  createSession(res, user.id);
  res.json({ user: publicUser(user) });
});
api.post('/auth/forgot', (req, res) => {
  if (tooMany('forgot:' + req.ip, 10)) return bad(res, SLOW_DOWN, 429);
  hit('forgot:' + req.ip);
  const u = one('SELECT id FROM users WHERE email = ?', str(req.body.email, 120).toLowerCase());
  const out = { ok: true };
  if (u) {
    const token = crypto.randomBytes(24).toString('hex');
    run('INSERT INTO password_resets (token,user_id,expires_at) VALUES (?,?,?)', token, u.id, Date.now() + 3600e3);
    sendEmail(u.id, 'reset', T.reset(token), { essential: true });
    if (!smtpOn) out.demoLink = '#/reset?token=' + token; // no email server: show the link on screen for the demo
  }
  res.json(out); // same answer whether or not the email exists
});
api.post('/auth/reset', (req, res) => {
  const r = one('SELECT * FROM password_resets WHERE token = ? AND used = 0 AND expires_at > ?', String(req.body.token || ''), Date.now());
  if (!r) return bad(res, 'That reset link has expired or was already used. Ask for a new one.');
  if (String(req.body.password || '').length < 8) return bad(res, 'Passwords need at least 8 characters.');
  const { hash, salt } = hashPassword(String(req.body.password));
  run('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?', hash, salt, r.user_id);
  run('UPDATE password_resets SET used = 1 WHERE token = ?', r.token);
  run('DELETE FROM sessions WHERE user_id = ?', r.user_id);
  createSession(res, r.user_id);
  res.json({ user: publicUser(one('SELECT * FROM users WHERE id = ?', r.user_id)) });
});
api.post('/auth/logout', (req, res) => { endSession(req, res); res.json({ ok: true }); });
api.get('/me', (req, res) => res.json({ user: req.user ? publicUser(one('SELECT * FROM users WHERE id = ?', req.user.id)) : null }));
api.patch('/me', requireUser, (req, res) => {
  const name = str(req.body.name, 60), phone = str(req.body.phone, 30);
  if (name.length < 2) return bad(res, 'Please enter your name.');
  run('UPDATE users SET name = ?, phone = ?, email_notifications = ? WHERE id = ?', name, phone, req.body.email_notifications === false ? 0 : 1, req.user.id);
  if (req.user.role === 'couple' && PARTIES.includes(req.body.party)) run('UPDATE users SET party = ? WHERE id = ?', req.body.party, req.user.id);
  res.json({ user: publicUser(one('SELECT * FROM users WHERE id = ?', req.user.id)) });
});
api.post('/me/password', requireUser, (req, res) => {
  const u = one('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!checkPassword(String(req.body.current || ''), u)) return bad(res, 'Your current password is wrong.');
  if (String(req.body.next || '').length < 8) return bad(res, 'New passwords need at least 8 characters.');
  const { hash, salt } = hashPassword(String(req.body.next));
  run('UPDATE users SET pass_hash = ?, salt = ? WHERE id = ?', hash, salt, u.id);
  res.json({ ok: true });
});

/* ---------------- photographers (public) ---------------- */
function photographerRows(where = 'p.approved = 1', ...args) {
  return all(`SELECT u.id, u.name, p.area, p.city, p.bio, p.years, p.reply_time, p.hue, p.map_x, p.map_y, p.approved,
     (SELECT MIN(price) FROM packages WHERE photographer_id = u.id AND active = 1) AS from_price,
     (SELECT ROUND(AVG(rating),1) FROM reviews WHERE photographer_id = u.id) AS rating,
     (SELECT COUNT(*) FROM reviews WHERE photographer_id = u.id) AS review_count,
     (SELECT GROUP_CONCAT(occasion) FROM photographer_occasions WHERE photographer_id = u.id) AS occasions
   FROM photographers p JOIN users u ON u.id = p.user_id WHERE ${where}`, ...args)
    .map(r => ({ ...r, occasions: r.occasions ? OCCASIONS.filter(o => r.occasions.split(',').includes(o)) : [], styles: stylesOf(r.id), photos: photosOf(r.id).slice(0, 3) }));
}
const photosOf = id => all('SELECT id, file, styles FROM photos WHERE photographer_id = ? ORDER BY id', id).map(p => ({ id: p.id, url: '/uploads/' + p.file, styles: p.styles ? p.styles.split(',') : [] }));
const stylesOf = id => all('SELECT style FROM photographer_styles WHERE photographer_id = ? ORDER BY signature DESC, rowid', id).map(r => r.style).filter(k => STYLE_KEYS.includes(k));
// Vibe Match score (0-100): how well a photographer's tagged styles cover the styles a couple wants.
// Signature style counts fully, other tagged styles 80%, and portfolio photos tagged with the style add up to 20%.
function vibeScore(p, wanted) {
  if (!wanted.length) return null;
  const all = photosOf(p.id), per = wanted.map(w => {
    const i = p.styles.indexOf(w), base = i === 0 ? 1 : i > 0 ? .8 : 0;
    const photoShare = all.length ? all.filter(x => x.styles.includes(w)).length / all.length : 0;
    return Math.min(1, base + photoShare * .2);
  });
  return Math.round(per.reduce((a, b) => a + b, 0) / wanted.length * 100);
}
function isFree(pid, date) {
  if (!isDate(date) || date <= today()) return false;
  if (one('SELECT 1 FROM blocked_dates WHERE photographer_id = ? AND date = ?', pid, date)) return false;
  if (one('SELECT 1 FROM external_busy WHERE photographer_id = ? AND date = ?', pid, date)) return false;
  return !one("SELECT 1 FROM bookings WHERE photographer_id = ? AND date = ? AND status IN ('pending','confirmed')", pid, date);
}
const favSet = user => new Set(user ? all('SELECT photographer_id FROM favourites WHERE user_id = ?', user.id).map(r => r.photographer_id) : []);

api.get('/photographers', (req, res) => {
  const { occasion, date, area, q } = req.query, maxPrice = Number(req.query.maxPrice) || 0, minRating = Number(req.query.minRating) || 0;
  const favs = favSet(req.user);
  let list = photographerRows().filter(p => p.from_price != null);
  if (OCCASIONS.includes(occasion)) list = list.filter(p => p.occasions.includes(occasion));
  if (area) list = list.filter(p => p.area === area);
  if (maxPrice) list = list.filter(p => p.from_price <= maxPrice);
  if (minRating) list = list.filter(p => (p.rating || 0) >= minRating);
  if (q) { const s = String(q).toLowerCase(); list = list.filter(p => (p.name + ' ' + p.area + ' ' + p.bio).toLowerCase().includes(s)); }
  if (req.query.favourites === '1') list = list.filter(p => favs.has(p.id));
  const wanted = String(req.query.styles || '').split(',').filter(k => STYLE_KEYS.includes(k));
  list.forEach(p => { p.match = vibeScore(p, wanted); p.matched = wanted.filter(w => p.styles.includes(w)); });
  if (wanted.length && req.query.anyMatch !== '1') list = list.filter(p => p.match > 0);
  list.forEach(p => { p.available = date ? isFree(p.id, date) : null; p.favourite = favs.has(p.id); });
  if (date && req.query.onlyFree === '1') list = list.filter(p => p.available);
  const sort = req.query.sort;
  list.sort((a, b) => (date ? (b.available - a.available) : 0) || (wanted.length && sort !== 'price' ? b.match - a.match : 0) ||
    (sort === 'price' ? a.from_price - b.from_price : sort === 'reviews' ? b.review_count - a.review_count : (b.rating || 0) - (a.rating || 0)));
  const areas = [...new Set(all('SELECT area FROM photographers WHERE approved = 1').map(r => r.area))].sort();
  res.json({ photographers: list, areas });
});

api.get('/photographers/:id', (req, res) => {
  const id = Number(req.params.id);
  const p = photographerRows('u.id = ?', id)[0];
  if (!p || (!p.approved && req.user?.id !== id && req.user?.role !== 'admin')) return bad(res, 'Photographer not found.', 404);
  p.photos = photosOf(id);
  p.favourite = favSet(req.user).has(id);
  p.packages = all('SELECT * FROM packages WHERE photographer_id = ? AND active = 1 ORDER BY sort, price', id);
  p.reviews = all('SELECT author_name, occasion, rating, body, created_at FROM reviews WHERE photographer_id = ? ORDER BY created_at DESC LIMIT 20', id);
  p.unavailable = [...all('SELECT date FROM blocked_dates WHERE photographer_id = ? AND date > ?', id, today()).map(r => r.date),
    ...all("SELECT date FROM bookings WHERE photographer_id = ? AND date > ? AND status IN ('pending','confirmed')", id, today()).map(r => r.date),
    ...all('SELECT date FROM external_busy WHERE photographer_id = ? AND date > ?', id, today()).map(r => r.date)];
  res.json({ photographer: p });
});

/* ---------------- favourites ---------------- */
api.post('/favourites/:id', requireUser, (req, res) => { run('INSERT OR IGNORE INTO favourites VALUES (?,?)', req.user.id, Number(req.params.id)); res.json({ favourite: true }); });
api.delete('/favourites/:id', requireUser, (req, res) => { run('DELETE FROM favourites WHERE user_id = ? AND photographer_id = ?', req.user.id, Number(req.params.id)); res.json({ favourite: false }); });

/* ---------------- bookings ---------------- */
const bookingSelect = `SELECT b.*, pu.name AS photographer_name, ph.hue, ph.area, cu.name AS couple_name, cu.email AS couple_email,
   (SELECT COUNT(*) FROM messages m WHERE m.booking_id = b.id AND m.read_at IS NULL AND m.sender_id != ?) AS unread,
   (SELECT 1 FROM reviews r WHERE r.booking_id = b.id) AS reviewed,
   (SELECT COALESCE(SUM(amount),0) FROM payments p WHERE p.booking_id = b.id AND p.kind IN ('deposit','balance') AND p.status = 'succeeded') AS paid
 FROM bookings b JOIN users pu ON pu.id = b.photographer_id JOIN photographers ph ON ph.user_id = b.photographer_id JOIN users cu ON cu.id = b.couple_id`;
const canSee = (u, b) => b && (u.role === 'admin' || b.couple_id === u.id || b.photographer_id === u.id);

api.post('/bookings', requireRole('couple'), (req, res) => {
  const pid = Number(req.body.photographer_id), date = req.body.date, occasion = req.body.occasion;
  const pro = one('SELECT * FROM photographers WHERE user_id = ? AND approved = 1', pid);
  if (!pro) return bad(res, 'That photographer isn’t taking bookings.');
  const pk = one('SELECT * FROM packages WHERE id = ? AND photographer_id = ? AND active = 1', Number(req.body.package_id), pid);
  if (!pk) return bad(res, 'Please choose one of this photographer’s packages.');
  if (!OCCASIONS.includes(occasion)) return bad(res, 'Please choose the occasion.');
  if (!one('SELECT 1 FROM photographer_occasions WHERE photographer_id = ? AND occasion = ?', pid, occasion)) return bad(res, 'This photographer doesn\u2019t cover that occasion.');
  if (!isFree(pid, date)) return bad(res, 'Sorry, that date was just taken. Please pick another.', 409);
  const names = str(req.body.names, 80) || req.user.name;
  const card = checkCard(req.body.card);
  if (!card.ok) return bad(res, card.error, 402);
  let id, pay;
  try {
    db.exec('BEGIN');
    id = Number(run(`INSERT INTO bookings (couple_id,photographer_id,package_id,package_name,hours,price,deposit,date,occasion,names,venue,note,status,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'pending',?,?)`, req.user.id, pid, pk.id, pk.name, pk.hours, pk.price, Math.round(pk.price * .2), date, occasion,
      names, str(req.body.venue, 120), str(req.body.note, 600), Date.now(), Date.now()).lastInsertRowid);
    pay = charge({ bookingId: id, userId: req.user.id, kind: 'deposit', amount: Math.round(pk.price * .2), card });
    db.exec('COMMIT');
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch (_) { }
    if (/UNIQUE constraint failed/i.test(e.message)) return bad(res, 'Sorry, that date was just taken. Please pick another. You have not been charged.', 409);
    console.error('Booking failed:', e);
    return bad(res, 'Something went wrong making your booking. You have not been charged. Please try again.', 500);
  }
  const full = one(bookingSelect + ' WHERE b.id = ?', req.user.id, id);
  sendEmail(req.user.id, 'receipt', T.bookingRequested(full, null, pay), { essential: true });
  sendEmail(pid, 'booking', T.bookingNew(full));
  notify(pid, `New booking: ${names}, ${pk.name} on ${nice(date)}`, `#/studio/bookings/${id}`);
  push(pid, 'booking', { id, kind: 'new' }); pushAdmins('changed', {});
  res.status(201).json({ booking: full, payment: pay });
});

api.get('/bookings', requireUser, (req, res) => {
  const u = req.user;
  const where = u.role === 'couple' ? 'b.couple_id = ?' : u.role === 'photographer' ? 'b.photographer_id = ?' : '1 = 1 OR b.id = ?';
  res.json({ bookings: all(bookingSelect + ` WHERE ${where} ORDER BY b.created_at DESC`, u.id, u.id) });
});

api.get('/bookings/:id', requireUser, (req, res) => {
  const b = one(bookingSelect + ' WHERE b.id = ?', req.user.id, Number(req.params.id));
  if (!canSee(req.user, b)) return bad(res, 'Booking not found.', 404);
  run('UPDATE messages SET read_at = ? WHERE booking_id = ? AND sender_id != ? AND read_at IS NULL', Date.now(), b.id, req.user.id);
  const messages = all(`SELECT m.id, m.body, m.created_at, m.sender_id, u.name AS sender_name, u.role AS sender_role
    FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.booking_id = ? ORDER BY m.id`, b.id);
  const pkg = b.package_id ? one('SELECT * FROM packages WHERE id = ?', b.package_id) : null;
  res.json({ booking: { ...b, unread: 0 }, messages, package: pkg, payments: paymentsFor(b.id) });
});

api.patch('/bookings/:id', requireUser, (req, res) => {
  const b = one('SELECT * FROM bookings WHERE id = ?', Number(req.params.id)), u = req.user, action = req.body.action;
  if (!canSee(u, b)) return bad(res, 'Booking not found.', 404);
  const isPro = u.id === b.photographer_id, isCouple = u.id === b.couple_id, admin = u.role === 'admin';
  const rules = {
    confirm: { ok: (isPro || admin) && b.status === 'pending', to: 'confirmed' },
    decline: { ok: (isPro || admin) && b.status === 'pending', to: 'declined' },
    complete: { ok: (isPro || admin) && b.status === 'confirmed' && b.date <= today(), to: 'completed' },
    cancel: { ok: (isCouple || isPro || admin) && ['pending', 'confirmed'].includes(b.status), to: 'cancelled' }
  };
  const r = rules[action];
  if (!r || !r.ok) return bad(res, 'That change isn’t possible for this booking.');
  const refund = tx(() => {
    run('UPDATE bookings SET status = ?, updated_at = ? WHERE id = ?', r.to, Date.now(), b.id);
    return ['declined', 'cancelled'].includes(r.to) ? refundBooking(b.id) : null;
  });
  const full = one(bookingSelect + ' WHERE b.id = ?', u.id, b.id);
  if (r.to === 'confirmed') sendEmail(b.couple_id, 'booking', T.confirmed(full));
  if (r.to === 'declined') sendEmail(b.couple_id, 'refund', T.declined(full, refund), { essential: !!refund });
  if (r.to === 'completed') sendEmail(b.couple_id, 'booking', T.completed(full));
  // Who cancelled decides the wording: the client, the photographer or the Jubilee team.
  const by = isCouple ? 'client' : isPro ? 'photographer' : 'jubilee';
  if (r.to === 'cancelled') { sendEmail(b.couple_id, 'refund', T.cancelledForClient(full, refund, by), { essential: !!refund }); if (!isPro) sendEmail(b.photographer_id, 'booking', T.cancelledForPro(full, by)); }
  const pName = one('SELECT name FROM users WHERE id = ?', b.photographer_id).name;
  const text = { confirmed: `${pName} confirmed your ${b.occasion.toLowerCase()} on ${nice(b.date)}!`, declined: `${pName} can’t make ${nice(b.date)}. Your deposit has been refunded.`,
    completed: `Your ${b.occasion.toLowerCase()} photos are on their way. How did ${pName} do? Leave a review.`, cancelled: '' }[r.to];
  if (r.to !== 'cancelled') notify(b.couple_id, text, `#/bookings/${b.id}`);
  else {
    const money = refund ? ` ${gbp(refund.amount)} has been refunded.` : '';
    if (!isCouple) notify(b.couple_id, (by === 'photographer' ? `${pName} had to cancel` : 'Jubilee cancelled') + ` your booking for ${nice(b.date)}.${money}`, `#/bookings/${b.id}`);
    if (!isPro) notify(b.photographer_id, (by === 'client' ? `${b.names} cancelled` : 'Jubilee cancelled') + ` the booking for ${nice(b.date)}.`, `#/studio/bookings/${b.id}`);
  }
  [b.couple_id, b.photographer_id].forEach(id => push(id, 'booking', { id: b.id, kind: r.to }));
  pushAdmins('changed', {});
  res.json({ booking: one(bookingSelect + ' WHERE b.id = ?', u.id, b.id) });
});

api.post('/bookings/:id/pay', requireRole('couple'), (req, res) => {
  const b = one(bookingSelect + ' WHERE b.id = ? AND b.couple_id = ?', req.user.id, Number(req.params.id), req.user.id);
  if (!b) return bad(res, 'Booking not found.', 404);
  if (b.status !== 'confirmed') return bad(res, 'You can pay the balance once your photographer has confirmed.');
  const due = b.price - paidSoFar(b.id);
  if (due <= 0) return bad(res, 'This booking is already paid in full.');
  const card = checkCard(req.body.card);
  if (!card.ok) return bad(res, card.error, 402);
  const pay = charge({ bookingId: b.id, userId: req.user.id, kind: 'balance', amount: due, card });
  sendEmail(b.couple_id, 'receipt', T.balancePaid(b, pay), { essential: true });
  sendEmail(b.photographer_id, 'payment', T.balanceForPro(b, pay));
  notify(b.photographer_id, `${b.names} paid their ${gbp(due)} balance`, `#/studio/bookings/${b.id}`);
  [b.couple_id, b.photographer_id].forEach(id => push(id, 'booking', { id: b.id, kind: 'paid' }));
  res.status(201).json({ payment: pay });
});

api.post('/bookings/:id/messages', requireUser, (req, res) => {
  const b = one('SELECT * FROM bookings WHERE id = ?', Number(req.params.id));
  if (!canSee(req.user, b) || req.user.role === 'admin') return bad(res, 'Booking not found.', 404);
  const body = str(req.body.body, 2000);
  if (!body) return bad(res, 'Type a message first.');
  const id = Number(run('INSERT INTO messages (booking_id,sender_id,body,created_at) VALUES (?,?,?,?)', b.id, req.user.id, body, Date.now()).lastInsertRowid);
  const other = req.user.id === b.couple_id ? b.photographer_id : b.couple_id;
  const msg = { id, body, created_at: Date.now(), sender_id: req.user.id, sender_name: req.user.name, sender_role: req.user.role, booking_id: b.id };
  push(other, 'message', msg); push(req.user.id, 'message', msg);
  const url = other === b.couple_id ? `#/bookings/${b.id}` : `#/studio/bookings/${b.id}`;
  notify(other, `New message from ${req.user.name}`, url);
  if (!one("SELECT 1 FROM emails WHERE user_id = ? AND kind = ? AND created_at > ?", other, 'message-' + b.id, Date.now() - 600e3))
    sendEmail(other, 'message-' + b.id, T.message(req.user.name, body, link(url)));
  res.status(201).json({ message: msg });
});

api.post('/bookings/:id/review', requireRole('couple'), (req, res) => {
  const b = one('SELECT * FROM bookings WHERE id = ? AND couple_id = ?', Number(req.params.id), req.user.id);
  if (!b) return bad(res, 'Booking not found.', 404);
  if (!(b.status === 'completed' || (b.status === 'confirmed' && b.date <= today()))) return bad(res, 'You can review once your shoot has happened.');
  if (one('SELECT 1 FROM reviews WHERE booking_id = ?', b.id)) return bad(res, 'You’ve already reviewed this booking.');
  const rating = int(req.body.rating, 1, 5), body = str(req.body.body, 1000);
  if (!rating) return bad(res, 'Pick a star rating.');
  if (body.length < 5) return bad(res, 'Tell others a little about it.');
  run('INSERT INTO reviews (booking_id,photographer_id,author_name,occasion,rating,body,created_at) VALUES (?,?,?,?,?,?,?)', b.id, b.photographer_id, b.names, b.occasion, rating, body, Date.now());
  notify(b.photographer_id, `${b.names} left you a ${rating}-star review`, '#/studio/profile');
  sendEmail(b.photographer_id, 'review', T.review(b, rating));
  res.status(201).json({ ok: true });
});

/* ---------------- email inbox (demo) ---------------- */
api.get('/emails', requireUser, (req, res) => {
  const everyone = req.user.role === 'admin' && req.query.all === '1';
  res.json({ smtp: smtpOn, emails: everyone
    ? all('SELECT id, to_email, subject, kind, status, created_at FROM emails ORDER BY id DESC LIMIT 200')
    : all('SELECT id, to_email, subject, kind, status, created_at FROM emails WHERE user_id = ? ORDER BY id DESC LIMIT 200', req.user.id) });
});
api.get('/emails/:id', requireUser, (req, res) => {
  const e = one('SELECT * FROM emails WHERE id = ?', Number(req.params.id));
  if (!e || (e.user_id !== req.user.id && req.user.role !== 'admin')) return bad(res, 'Email not found.', 404);
  res.json({ email: e });
});

/* ---------------- notifications ---------------- */
api.get('/notifications', requireUser, (req, res) => res.json({
  notifications: all('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30', req.user.id),
  unread: one('SELECT COUNT(*) n FROM notifications WHERE user_id = ? AND read_at IS NULL', req.user.id).n
}));
api.post('/notifications/read', requireUser, (req, res) => { run('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', Date.now(), req.user.id); res.json({ ok: true }); });

/* ---------------- photographer studio ---------------- */
const studio = express.Router();
studio.use(requireRole('photographer'));
api.use('/studio', studio);

studio.get('/', (req, res) => {
  const id = req.user.id, p = photographerRows('u.id = ?', id)[0];
  const bookings = all("SELECT status, price, date FROM bookings WHERE photographer_id = ?", id);
  const collected = one(`SELECT COALESCE(SUM(p.amount),0) n FROM payments p JOIN bookings b ON b.id = p.booking_id
    WHERE b.photographer_id = ? AND b.status IN ('confirmed','completed') AND p.kind IN ('deposit','balance') AND p.status = 'succeeded'`, id).n;
  const live = bookings.filter(b => ['pending', 'confirmed', 'completed'].includes(b.status));
  res.json({
    profile: { ...p, photos: photosOf(id) },
    stats: {
      pending: bookings.filter(b => b.status === 'pending').length,
      confirmed: bookings.filter(b => b.status === 'confirmed').length,
      value: live.reduce((s, b) => s + b.price, 0),
      earned: Math.round(collected * (1 - FEE_RATE)),
      next: (bookings.filter(b => b.status === 'confirmed' && b.date >= today()).sort((a, b) => a.date < b.date ? -1 : 1)[0] || {}).date || null
    }
  });
});
studio.put('/profile', (req, res) => {
  const occ = (Array.isArray(req.body.occasions) ? req.body.occasions : []).filter(o => OCCASIONS.includes(o));
  if (!occ.length) return bad(res, 'Choose at least one occasion you photograph.');
  tx(() => {
    run('UPDATE photographers SET area = ?, bio = ?, years = ?, reply_time = ? WHERE user_id = ?',
      str(req.body.area, 60) || 'Birmingham', str(req.body.bio, 600), int(req.body.years, 0, 60) ?? 1, str(req.body.reply_time, 20) || '2 hrs', req.user.id);
    run('DELETE FROM photographer_occasions WHERE photographer_id = ?', req.user.id);
    occ.forEach(o => run('INSERT INTO photographer_occasions VALUES (?,?)', req.user.id, o));
    if (Array.isArray(req.body.styles)) {
      const st = [...new Set(req.body.styles)].filter(k => STYLE_KEYS.includes(k)).slice(0, 4);
      const sig = st.includes(req.body.signature) ? req.body.signature : st[0];
      run('DELETE FROM photographer_styles WHERE photographer_id = ?', req.user.id);
      st.forEach(k => run('INSERT INTO photographer_styles (photographer_id, style, signature) VALUES (?,?,?)', req.user.id, k, k === sig ? 1 : 0));
    }
  });
  res.json({ ok: true });
});
studio.get('/packages', (req, res) => res.json({ packages: all('SELECT * FROM packages WHERE photographer_id = ? ORDER BY sort, id', req.user.id) }));
function pkgFields(b) {
  const f = { name: str(b.name, 40), price: int(b.price, 25, 100000), hours: int(b.hours, 1, 24), photos: int(b.photos, 1, 5000), delivery_days: int(b.delivery_days, 1, 365) ?? 28,
    engagement_shoot: b.engagement_shoot ? 1 : 0, second_shooter: b.second_shooter ? 1 : 0, album: b.album ? 1 : 0, active: b.active === false || b.active === 0 ? 0 : 1 };
  if (!f.name || !f.price || !f.hours || !f.photos) return null;
  return f;
}
studio.post('/packages', (req, res) => {
  const f = pkgFields(req.body); if (!f) return bad(res, 'Give the package a name, price, hours and number of photos.');
  const sort = (one('SELECT MAX(sort) m FROM packages WHERE photographer_id = ?', req.user.id).m ?? -1) + 1;
  const id = run(`INSERT INTO packages (photographer_id,name,price,hours,photos,delivery_days,engagement_shoot,second_shooter,album,active,sort) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    req.user.id, f.name, f.price, f.hours, f.photos, f.delivery_days, f.engagement_shoot, f.second_shooter, f.album, f.active, sort).lastInsertRowid;
  res.status(201).json({ package: one('SELECT * FROM packages WHERE id = ?', Number(id)) });
});
studio.put('/packages/:id', (req, res) => {
  const p = one('SELECT * FROM packages WHERE id = ? AND photographer_id = ?', Number(req.params.id), req.user.id);
  if (!p) return bad(res, 'Package not found.', 404);
  const f = pkgFields({ ...p, ...req.body }); if (!f) return bad(res, 'Give the package a name, price, hours and number of photos.');
  if (!f.active && one('SELECT COUNT(*) n FROM packages WHERE photographer_id = ? AND active = 1 AND id != ?', req.user.id, p.id).n === 0) return bad(res, 'Keep at least one package on so clients can book you.');
  run(`UPDATE packages SET name=?,price=?,hours=?,photos=?,delivery_days=?,engagement_shoot=?,second_shooter=?,album=?,active=? WHERE id=?`,
    f.name, f.price, f.hours, f.photos, f.delivery_days, f.engagement_shoot, f.second_shooter, f.album, f.active, p.id);
  res.json({ package: one('SELECT * FROM packages WHERE id = ?', p.id) });
});
studio.delete('/packages/:id', (req, res) => {
  if (one('SELECT COUNT(*) n FROM packages WHERE photographer_id = ?', req.user.id).n <= 1) return bad(res, 'You need at least one package.');
  run('DELETE FROM packages WHERE id = ? AND photographer_id = ?', Number(req.params.id), req.user.id);
  res.json({ ok: true });
});
studio.get('/calendar', (req, res) => res.json({
  blocked: all('SELECT date FROM blocked_dates WHERE photographer_id = ?', req.user.id).map(r => r.date),
  bookings: all("SELECT id, date, names, status, package_name FROM bookings WHERE photographer_id = ? AND status IN ('pending','confirmed','completed')", req.user.id),
  external: all('SELECT date, summary FROM external_busy WHERE photographer_id = ?', req.user.id)
}));
studio.post('/blocked', (req, res) => {
  const date = req.body.date; if (!isDate(date)) return bad(res, 'Bad date.');
  if (one("SELECT 1 FROM bookings WHERE photographer_id = ? AND date = ? AND status IN ('pending','confirmed')", req.user.id, date)) return bad(res, 'You have a booking that day.');
  const had = one('SELECT 1 FROM blocked_dates WHERE photographer_id = ? AND date = ?', req.user.id, date);
  if (had) run('DELETE FROM blocked_dates WHERE photographer_id = ? AND date = ?', req.user.id, date);
  else run('INSERT INTO blocked_dates VALUES (?,?)', req.user.id, date);
  res.json({ blocked: !had });
});
studio.post('/photos', express.json({ limit: '12mb' }), (req, res) => {
  const m = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(String(req.body.data || ''));
  if (!m) return bad(res, 'Upload a JPEG, PNG or WebP image.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 8 * 1024 * 1024) return bad(res, 'Photos must be under 8 MB.');
  if (one('SELECT COUNT(*) n FROM photos WHERE photographer_id = ?', req.user.id).n >= 24) return bad(res, 'You can have up to 24 portfolio photos.');
  const file = `${req.user.id}-${crypto.randomBytes(8).toString('hex')}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  fs.writeFileSync(path.join(UPLOADS, file), buf);
  const tags = (Array.isArray(req.body.styles) ? req.body.styles : []).filter(k => STYLE_KEYS.includes(k)).slice(0, 3);
  const id = run('INSERT INTO photos (photographer_id,file,styles,created_at) VALUES (?,?,?,?)', req.user.id, file, tags.join(','), Date.now()).lastInsertRowid;
  res.status(201).json({ photo: { id: Number(id), url: '/uploads/' + file, styles: tags } });
});
studio.patch('/photos/:id', (req, res) => {
  const p = one('SELECT * FROM photos WHERE id = ? AND photographer_id = ?', Number(req.params.id), req.user.id);
  if (!p) return bad(res, 'Photo not found.', 404);
  const tags = (Array.isArray(req.body.styles) ? req.body.styles : []).filter(k => STYLE_KEYS.includes(k)).slice(0, 3);
  run('UPDATE photos SET styles = ? WHERE id = ?', tags.join(','), p.id);
  res.json({ styles: tags });
});
studio.delete('/photos/:id', (req, res) => {
  const p = one('SELECT * FROM photos WHERE id = ? AND photographer_id = ?', Number(req.params.id), req.user.id);
  if (!p) return bad(res, 'Photo not found.', 404);
  run('DELETE FROM photos WHERE id = ?', p.id);
  fs.rm(path.join(UPLOADS, p.file), () => {});
  res.json({ ok: true });
});

/* ---------------- calendar sync ---------------- */
const feedUrls = (req, token) => {
  const base = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const https = `${base}/cal/${token}.ics`;
  return { feed: https, webcal: https.replace(/^https?:\/\//, 'webcal://'), google: 'https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(https.replace(/^https?:\/\//, 'webcal://')) };
};
api.get('/calendar', requireUser, (req, res) => {
  const imp = req.user.role === 'photographer' ? one('SELECT source, url, last_synced, last_error, busy_days FROM calendar_imports WHERE photographer_id = ?', req.user.id) : null;
  res.json({ ...feedUrls(req, cal.feedToken(req.user.id)), import: imp || null, local: /localhost|127\.0\.0\.1/.test(req.get('host') || '') && !process.env.APP_URL });
});
api.post('/calendar/reset', requireUser, (req, res) => res.json(feedUrls(req, cal.resetFeedToken(req.user.id))));
studio.post('/calendar/import', async (req, res) => {
  try {
    const n = req.body.ics ? cal.importFile(req.user.id, String(req.body.ics).slice(0, 5e6)) : await cal.syncUrl(req.user.id, req.body.url);
    res.json({ busy_days: n, import: one('SELECT source, url, last_synced, last_error, busy_days FROM calendar_imports WHERE photographer_id = ?', req.user.id) });
  } catch (e) { bad(res, e.message); }
});
studio.delete('/calendar/import', (req, res) => { cal.disconnect(req.user.id); res.json({ ok: true }); });
api.get('/bookings/:id/ics', requireUser, (req, res) => {
  const b = one(bookingSelect + ' WHERE b.id = ?', req.user.id, Number(req.params.id));
  if (!canSee(req.user, b)) return bad(res, 'Booking not found.', 404);
  res.set({ 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': `attachment; filename="jubilee-booking-${b.id}.ics"` });
  res.send(cal.buildCalendar('Jubilee booking', [cal.eventFor(b, req.user.id === b.photographer_id, (process.env.APP_URL || `${req.protocol}://${req.get('host')}`))]));
});
// Public, secret-token iCal feed: /cal/<token>.ics (mounted in index.js)
function calendarFeed(req, res) {
  const row = one('SELECT user_id FROM calendar_feeds WHERE token = ?', String(req.params.token || ''));
  if (!row) return res.status(404).send('Calendar not found');
  const u = one('SELECT id, role, name FROM users WHERE id = ?', row.user_id);
  const where = u.role === 'photographer' ? 'b.photographer_id = ?' : 'b.couple_id = ?';
  const list = all(bookingSelect + ` WHERE ${where} AND b.status IN ('pending','confirmed','completed')`, u.id, u.id);
  const appUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  res.set({ 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-cache' });
  res.send(cal.buildCalendar(u.role === 'photographer' ? `Jubilee: ${u.name} bookings` : 'Jubilee: my photo bookings', list.map(b => cal.eventFor(b, u.role === 'photographer', appUrl))));
}

/* ---------------- admin ---------------- */
const admin = express.Router();
admin.use(requireRole('admin'));
api.use('/admin', admin);
admin.get('/', (req, res) => {
  const b = all('SELECT status, price, deposit, created_at FROM bookings');
  const live = b.filter(x => ['pending', 'confirmed', 'completed'].includes(x.status));
  res.json({
    stats: {
      couples: one("SELECT COUNT(*) n FROM users WHERE role='couple'").n,
      photographers: one("SELECT COUNT(*) n FROM photographers WHERE approved = 1").n,
      awaiting: one("SELECT COUNT(*) n FROM photographers WHERE approved = 0").n,
      bookings: live.length,
      gmv: live.reduce((s, x) => s + x.price, 0),
      commission: Math.round(live.reduce((s, x) => s + x.price, 0) * FEE_RATE),
      collected: one(`SELECT COALESCE(SUM(CASE WHEN kind = 'refund' THEN -amount ELSE amount END),0) n FROM payments`).n
    },
    photographers: photographerRows('1 = 1').map(p => ({ ...p, email: one('SELECT email FROM users WHERE id = ?', p.id).email })),
    users: all('SELECT id, name, email, role, party, created_at FROM users ORDER BY created_at DESC, id DESC').map(u => ({ ...u, party: partyOf(u) })),
    bookings: all(bookingSelect + ' ORDER BY b.created_at DESC LIMIT 200', req.user.id),
    payments: all(`SELECT p.*, u.name AS payer, b.names, pu.name AS photographer_name FROM payments p JOIN users u ON u.id = p.user_id
      JOIN bookings b ON b.id = p.booking_id JOIN users pu ON pu.id = b.photographer_id ORDER BY p.id DESC LIMIT 200`),
    emails: all('SELECT id, to_email, subject, kind, status, error, created_at FROM emails ORDER BY id DESC LIMIT 200'),
    smtp: smtpOn
  });
});
admin.patch('/photographers/:id', (req, res) => {
  const id = Number(req.params.id), approved = req.body.approved ? 1 : 0;
  run('UPDATE photographers SET approved = ? WHERE user_id = ?', approved, id);
  if (approved) sendEmail(id, 'approved', T.approved());
  notify(id, approved ? 'Your Jubilee profile is approved and live. Clients can now book you!' : 'Your profile has been hidden by the Jubilee team.', '#/studio');
  res.json({ ok: true });
});

module.exports = { api, calendarFeed };
