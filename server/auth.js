// Accounts and sessions: scrypt-hashed passwords, random session tokens in an httpOnly cookie.
const crypto = require('crypto');
const { one, run } = require('./db');

const COOKIE = 'jubilee_session';
const THIRTY_DAYS = 30 * 24 * 3600 * 1000;

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}
function checkPassword(password, user) {
  const { hash } = hashPassword(password, user.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.pass_hash, 'hex'));
}

function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  run('INSERT INTO sessions (token, user_id, expires_at) VALUES (?,?,?)', token, userId, Date.now() + THIRTY_DAYS);
  res.cookie(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', maxAge: THIRTY_DAYS,
    secure: process.env.NODE_ENV === 'production'
  });
}
function endSession(req, res) {
  const token = readCookie(req);
  if (token) run('DELETE FROM sessions WHERE token = ?', token);
  res.clearCookie(COOKIE);
}
function readCookie(req) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}

// Attaches req.user (or null) on every request.
function loadUser(req, _res, next) {
  req.user = null;
  const token = readCookie(req);
  if (token) {
    const row = one(`SELECT u.id, u.email, u.name, u.role, u.phone FROM sessions s
      JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?`, token, Date.now());
    if (row) req.user = row;
  }
  next();
}

const requireUser = (req, res, next) => req.user ? next() : res.status(401).json({ error: 'Please log in first.' });
const requireRole = (...roles) => (req, res, next) =>
  !req.user ? res.status(401).json({ error: 'Please log in first.' })
  : roles.includes(req.user.role) ? next()
  : res.status(403).json({ error: 'Your account can’t do that.' });

module.exports = { hashPassword, checkPassword, createSession, endSession, loadUser, requireUser, requireRole };
