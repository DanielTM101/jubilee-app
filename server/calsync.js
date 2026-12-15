// Calendar sync.
//  - Export: every user gets a private iCal (.ics) feed of their bookings that Google Calendar,
//    Apple Calendar or Outlook can subscribe to.
//  - Import: photographers can connect their existing calendar (iCal URL or an .ics file) and
//    any day with an event there is treated as busy, so couples can't book it.
const crypto = require('crypto');
const dns = require('dns').promises;
const net = require('net');
const { one, all, run, tx } = require('./db');

const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const icsDate = s => s.replace(/-/g, '');
const nextDay = s => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return ymd(d); };
const stamp = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
const escText = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// iCal lines must be folded at 75 octets.
const fold = line => { const out = []; let s = line; while (Buffer.byteLength(s) > 74) { let i = 74; while (Buffer.byteLength(s.slice(0, i)) > 74) i--; out.push(s.slice(0, i)); s = ' ' + s.slice(i); } out.push(s); return out.join('\r\n'); };

function feedToken(userId) {
  const row = one('SELECT token FROM calendar_feeds WHERE user_id = ?', userId);
  if (row) return row.token;
  const token = crypto.randomBytes(20).toString('hex');
  run('INSERT INTO calendar_feeds (user_id, token) VALUES (?,?)', userId, token);
  return token;
}
function resetFeedToken(userId) {
  run('DELETE FROM calendar_feeds WHERE user_id = ?', userId);
  return feedToken(userId);
}

function eventFor(b, forPro, appUrl) {
  const title = forPro ? `${b.occasion}: ${b.names} (${b.package_name})` : `${b.occasion} photos with ${b.photographer_name}`;
  const desc = [`${b.package_name} package, ${b.hours} hours`, forPro ? `Client: ${b.names} (${b.couple_email || ''})` : `Photographer: ${b.photographer_name}`,
    b.note ? `Notes: ${b.note}` : '', b.status === 'pending' ? 'Awaiting confirmation' : '', `${appUrl}/#/${forPro ? 'studio/' : ''}bookings/${b.id}`].filter(Boolean).join('\n');
  return ['BEGIN:VEVENT', `UID:jubilee-booking-${b.id}@jubilee`, `DTSTAMP:${stamp(b.updated_at || Date.now())}`,
    `DTSTART;VALUE=DATE:${icsDate(b.date)}`, `DTEND;VALUE=DATE:${icsDate(nextDay(b.date))}`,
    `SUMMARY:${escText((b.status === 'pending' ? '[Pending] ' : '') + title)}`, `LOCATION:${escText(b.venue)}`, `DESCRIPTION:${escText(desc)}`,
    `STATUS:${b.status === 'pending' ? 'TENTATIVE' : 'CONFIRMED'}`, 'TRANSP:OPAQUE', 'END:VEVENT'];
}
function buildCalendar(name, events) {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Jubilee//Bookings//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${escText(name)}`, 'X-PUBLISHED-TTL:PT15M', 'REFRESH-INTERVAL;VALUE=DURATION:PT15M', ...events.flat(), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

/* ---------- import ---------- */
function parseIcsDate(v) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?/.exec(v.trim());
  if (!m) return null;
  return { date: `${m[1]}-${m[2]}-${m[3]}`, allDay: !m[4], hasTime: !!m[4], end: m[4] ? `${m[4]}${m[5]}` : '' };
}
// Returns [{date, summary}] for every day covered by an event (all-day end dates are exclusive).
function parseIcs(text) {
  const lines = String(text).replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const days = new Map(); let ev = null;
  const horizon = ymd(new Date(Date.now() + 2 * 365 * 864e5)), today = ymd(new Date());
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = {}; continue; }
    if (line === 'END:VEVENT') {
      if (ev && ev.start && ev.status !== 'CANCELLED' && ev.transp !== 'TRANSPARENT') {
        let d = ev.start.date;
        let last = ev.end ? ev.end.date : d;
        if (ev.end && ev.end.allDay && last > d) last = ymd(new Date(new Date(last + 'T12:00:00Z').getTime() - 864e5)); // exclusive end
        if (ev.end && !ev.end.allDay && ev.end.end === '0000' && last > d) last = ymd(new Date(new Date(last + 'T12:00:00Z').getTime() - 864e5));
        for (let i = 0; d <= last && i < 60; i++, d = nextDay(d)) if (d >= today && d <= horizon && !days.has(d)) days.set(d, ev.summary || 'Busy');
      }
      ev = null; continue;
    }
    if (!ev) continue;
    const idx = line.indexOf(':'); if (idx < 0) continue;
    const key = line.slice(0, idx).split(';')[0].toUpperCase(), val = line.slice(idx + 1);
    if (key === 'DTSTART') ev.start = parseIcsDate(val);
    else if (key === 'DTEND') ev.end = parseIcsDate(val);
    else if (key === 'SUMMARY') ev.summary = val.replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ').slice(0, 80);
    else if (key === 'STATUS') ev.status = val.trim().toUpperCase();
    else if (key === 'TRANSP') ev.transp = val.trim().toUpperCase();
  }
  return [...days].map(([date, summary]) => ({ date, summary }));
}
function saveBusy(pid, days, source, url) {
  tx(() => {
    run('DELETE FROM external_busy WHERE photographer_id = ?', pid);
    days.forEach(d => run('INSERT OR IGNORE INTO external_busy (photographer_id, date, summary) VALUES (?,?,?)', pid, d.date, d.summary));
    run(`INSERT INTO calendar_imports (photographer_id, source, url, last_synced, last_error, busy_days) VALUES (?,?,?,?, '', ?)
      ON CONFLICT(photographer_id) DO UPDATE SET source = excluded.source, url = excluded.url, last_synced = excluded.last_synced, last_error = '', busy_days = excluded.busy_days`,
      pid, source, url, Date.now(), days.length);
  });
}
// Only fetch calendars from the public internet, never from this server's own network.
const PRIVATE = new net.BlockList();
[['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.168.0.0', 16], ['224.0.0.0', 4], ['240.0.0.0', 4]].forEach(([a, p]) => PRIVATE.addSubnet(a, p, 'ipv4'));
[['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]].forEach(([a, p]) => PRIVATE.addSubnet(a, p, 'ipv6'));
const isPrivate = ({ address, family }) => {
  const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address); // IPv4-mapped IPv6
  return m ? PRIVATE.check(m[1], 'ipv4') : PRIVATE.check(address, family === 6 ? 'ipv6' : 'ipv4');
};
async function assertPublic(u) {
  const { protocol, hostname } = new URL(u);
  if (!/^https?:$/.test(protocol)) throw new Error('Calendar addresses must start with https:// or webcal://');
  const addrs = await dns.lookup(hostname.replace(/^\[|\]$/g, ''), { all: true }).catch(() => { throw new Error('Couldn\u2019t find that calendar server. Check the address.'); });
  if (!addrs.length || addrs.some(isPrivate)) throw new Error('That calendar address isn\u2019t reachable from Jubilee. Use the public iCal link.');
}
// fetch(), but every redirect hop is checked too, so a public link can't bounce to a private address.
async function safeFetch(u, opts, hops = 5) {
  for (let i = 0; i <= hops; i++) {
    await assertPublic(u);
    const res = await fetch(u, { ...opts, redirect: 'manual' });
    if (res.status < 300 || res.status > 399 || !res.headers.get('location')) return res;
    u = new URL(res.headers.get('location'), u).href;
  }
  throw new Error('The calendar address redirected too many times.');
}

async function syncUrl(pid, url) {
  let u = String(url || '').trim().replace(/^webcal:\/\//i, 'https://');
  if (!/^https?:\/\/[^\s]+$/i.test(u)) throw new Error('Paste the calendar\u2019s iCal address. It starts with https:// or webcal:// and usually ends in .ics');
  try {
    const res = await safeFetch(u, { signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'Jubilee calendar sync' } });
    if (!res.ok) throw new Error(`The calendar server answered ${res.status}. Check the address is the secret/public iCal link.`);
    const text = await res.text();
    if (!text.includes('BEGIN:VCALENDAR')) throw new Error('That address didn\u2019t return a calendar. Use the iCal (.ics) link, not the normal web link.');
    const days = parseIcs(text);
    saveBusy(pid, days, 'url', u);
    return days.length;
  } catch (e) {
    const msg = e.name === 'TimeoutError' ? 'The calendar took too long to respond.' : e.message;
    run(`INSERT INTO calendar_imports (photographer_id, source, url, last_error) VALUES (?, 'url', ?, ?)
      ON CONFLICT(photographer_id) DO UPDATE SET url = excluded.url, source = 'url', last_error = excluded.last_error`, pid, u, msg);
    throw new Error(msg);
  }
}
function importFile(pid, text) {
  if (!String(text).includes('BEGIN:VCALENDAR')) throw new Error('That file isn\u2019t a calendar (.ics) file.');
  const days = parseIcs(text);
  saveBusy(pid, days, 'file', '');
  return days.length;
}
function disconnect(pid) { tx(() => { run('DELETE FROM external_busy WHERE photographer_id = ?', pid); run('DELETE FROM calendar_imports WHERE photographer_id = ?', pid); }); }

// Re-sync linked calendars every 30 minutes.
function startAutoSync() {
  const tick = () => all("SELECT photographer_id, url FROM calendar_imports WHERE source = 'url' AND url != ''")
    .forEach(r => syncUrl(r.photographer_id, r.url).catch(() => { }));
  setInterval(tick, 30 * 60 * 1000).unref();
}

module.exports = { feedToken, resetFeedToken, eventFor, buildCalendar, parseIcs, syncUrl, importFile, disconnect, startAutoSync };
