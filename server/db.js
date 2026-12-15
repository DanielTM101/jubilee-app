// Database: Node's built-in SQLite (no native installs needed).
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_FILE = path.join(DATA_DIR, 'jubilee.db');

const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('couple','photographer','admin')),
  phone TEXT DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS photographers (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  area TEXT NOT NULL DEFAULT 'Birmingham',
  city TEXT NOT NULL DEFAULT 'Birmingham',
  bio TEXT NOT NULL DEFAULT '',
  years INTEGER NOT NULL DEFAULT 1,
  reply_time TEXT NOT NULL DEFAULT '2 hrs',
  hue INTEGER NOT NULL DEFAULT 40,
  map_x INTEGER NOT NULL DEFAULT 160,
  map_y INTEGER NOT NULL DEFAULT 75,
  approved INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS photographer_occasions (
  photographer_id INTEGER NOT NULL REFERENCES photographers(user_id) ON DELETE CASCADE,
  occasion TEXT NOT NULL,
  PRIMARY KEY (photographer_id, occasion)
);
CREATE TABLE IF NOT EXISTS packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  photographer_id INTEGER NOT NULL REFERENCES photographers(user_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price INTEGER NOT NULL,
  hours INTEGER NOT NULL,
  photos INTEGER NOT NULL,
  engagement_shoot INTEGER NOT NULL DEFAULT 0,
  second_shooter INTEGER NOT NULL DEFAULT 0,
  album INTEGER NOT NULL DEFAULT 0,
  delivery_days INTEGER NOT NULL DEFAULT 28,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  photographer_id INTEGER NOT NULL REFERENCES photographers(user_id) ON DELETE CASCADE,
  file TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS blocked_dates (
  photographer_id INTEGER NOT NULL REFERENCES photographers(user_id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  PRIMARY KEY (photographer_id, date)
);
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  couple_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  photographer_id INTEGER NOT NULL REFERENCES photographers(user_id) ON DELETE CASCADE,
  package_id INTEGER REFERENCES packages(id) ON DELETE SET NULL,
  package_name TEXT NOT NULL,
  hours INTEGER NOT NULL,
  price INTEGER NOT NULL,
  deposit INTEGER NOT NULL,
  date TEXT NOT NULL,
  occasion TEXT NOT NULL,
  names TEXT NOT NULL,
  venue TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('pending','confirmed','declined','cancelled','completed')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
-- A photographer can only hold one live booking per day.
CREATE UNIQUE INDEX IF NOT EXISTS one_booking_per_day
  ON bookings(photographer_id, date) WHERE status IN ('pending','confirmed');
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER UNIQUE REFERENCES bookings(id) ON DELETE SET NULL,
  photographer_id INTEGER NOT NULL REFERENCES photographers(user_id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  occasion TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS favourites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  photographer_id INTEGER NOT NULL REFERENCES photographers(user_id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, photographer_id)
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  link TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('deposit','balance','refund')),
  amount INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('succeeded','refunded')),
  card_brand TEXT NOT NULL DEFAULT '',
  card_last4 TEXT NOT NULL DEFAULT '',
  reference TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  html TEXT NOT NULL,
  text TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued',
  error TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS password_resets (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS photographer_styles (
  photographer_id INTEGER NOT NULL REFERENCES photographers(user_id) ON DELETE CASCADE,
  style TEXT NOT NULL,
  signature INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (photographer_id, style)
);
CREATE TABLE IF NOT EXISTS calendar_feeds (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS calendar_imports (
  photographer_id INTEGER PRIMARY KEY REFERENCES photographers(user_id) ON DELETE CASCADE,
  source TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  last_synced INTEGER,
  last_error TEXT NOT NULL DEFAULT '',
  busy_days INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS external_busy (
  photographer_id INTEGER NOT NULL REFERENCES photographers(user_id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (photographer_id, date)
);
`);

// Columns added after the first version: add them to older databases too.
for (const sql of ['ALTER TABLE users ADD COLUMN email_notifications INTEGER NOT NULL DEFAULT 1', "ALTER TABLE photos ADD COLUMN styles TEXT NOT NULL DEFAULT ''", "ALTER TABLE users ADD COLUMN party TEXT NOT NULL DEFAULT ''"]) {
  try { db.exec(sql); } catch (e) { /* already there */ }
}

// Small helpers so route code stays short.
const one = (sql, ...a) => db.prepare(sql).get(...a);
const all = (sql, ...a) => db.prepare(sql).all(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}

module.exports = { db, one, all, run, tx, DATA_DIR, DB_FILE };
