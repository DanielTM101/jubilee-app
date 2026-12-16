// Email notifications. Every email is saved (so it shows in the in-app demo inbox) and, if SMTP
// settings are present in .env, also sent for real through nodemailer.
const nodemailer = require('nodemailer');
const { one, run } = require('./db');

const APP_URL = (process.env.APP_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');
const FROM = process.env.MAIL_FROM || 'Jubilee <no-reply@jubilee.test>';
// Three ways to send real email, checked in this order:
//  1. BREVO_API_KEY  - Brevo's web API (works on Render's free plan, which blocks normal email ports)
//  2. RESEND_API_KEY - Resend's web API (also works on Render's free plan; needs your own domain to email other people)
//  3. SMTP_HOST      - normal email settings (works on your laptop or paid hosting)
// With none of these set, emails are only shown in the in-app inbox.
const brevoKey = process.env.BREVO_API_KEY, resendKey = process.env.RESEND_API_KEY;
const via = brevoKey ? 'brevo' : resendKey ? 'resend' : process.env.SMTP_HOST ? 'smtp' : null;
const smtpOn = !!via;
const transport = via === 'smtp' ? nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT) || 587,
  secure: Number(process.env.SMTP_PORT) === 465,
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
}) : null;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const gbp = n => '£' + Math.round(Number(n) || 0).toLocaleString('en-GB');
const nice = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const link = hash => APP_URL + '/' + hash;

// One branded layout for every email (table-based so it renders in Gmail and Outlook).
function layout({ preheader = '', heading, intro, rows = [], button, outro = '', note = '' }) {
  const rowHtml = rows.map(([k, v], i) => `<tr><td style="padding:10px 0;border-top:${i ? '1px solid #e8e8ee' : '0'};color:#6b6b78;font-size:14px">${esc(k)}</td><td style="padding:10px 0;border-top:${i ? '1px solid #e8e8ee' : '0'};text-align:right;font-weight:700;font-size:14px;color:#111114">${esc(v)}</td></tr>`).join('');
  const html = `<!doctype html><html><body style="margin:0;background:#f5f5f8;font-family:'Plus Jakarta Sans','Segoe UI',Helvetica,Arial,sans-serif;color:#111114">
<span style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f8;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="background:#ffffff;border-radius:18px 18px 0 0;padding:22px 28px;border-bottom:1px solid #ececf2">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="width:30px;height:30px;border-radius:9px;background:#6d4aff;color:#ffffff;font-weight:800;font-size:18px;text-align:center;line-height:30px">J</td><td style="padding-left:10px;color:#111114;font-size:22px;font-weight:800">Jubilee</td></tr></table></td></tr>
<tr><td style="background:#ffffff;padding:28px;border-radius:0 0 18px 18px">
  <h1 style="margin:0 0 12px;font-size:26px;line-height:1.15">${esc(heading)}</h1>
  <p style="margin:0 0 18px;font-size:16px;line-height:1.55;color:#3b3b46">${intro}</p>
  ${rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f8;border-radius:14px;padding:6px 16px;margin-bottom:20px">${rowHtml}</table>` : ''}
  ${button ? `<p style="margin:0 0 20px"><a href="${esc(button.url)}" style="display:inline-block;background:#6d4aff;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:12px">${esc(button.label)}</a></p>` : ''}
  ${outro ? `<p style="margin:0 0 8px;font-size:15px;line-height:1.55;color:#3b3b46">${outro}</p>` : ''}
  ${note ? `<p style="margin:16px 0 0;font-size:12px;color:#8b8b98">${note}</p>` : ''}
</td></tr>
<tr><td style="padding:16px 8px;text-align:center;font-size:12px;color:#8b8b98">Jubilee · Booking a photographer should be as easy as booking a taxi.<br>You can turn off notification emails in Settings.</td></tr>
</table></td></tr></table></body></html>`;
  const strip = s => String(s).replace(/<[^>]+>/g, '');
  const text = [heading, '', strip(intro), '', ...rows.map(([k, v]) => `${k}: ${v}`), '', button ? `${button.label}: ${button.url}` : '', strip(outro)].join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { html, text };
}

// Templates: each returns { subject, ...layout fields }.
const T = {
  welcome: u => ({ subject: 'Welcome to Jubilee', heading: `Welcome, ${u.name}!`, intro: u.role === 'photographer'
      ? 'Your studio is ready. Set up your packages, open your calendar and add portfolio photos. The Jubilee team will approve your profile shortly.'
      : 'Find a photographer for your wedding, engagement or thanksgiving in minutes: pick your date, compare set-price packages and book.',
    button: { label: u.role === 'photographer' ? 'Set up my studio' : 'Find a photographer', url: link(u.role === 'photographer' ? '#/studio/packages' : '#/search') } }),
  bookingRequested: (b, p, pay) => ({ subject: `Booking request sent to ${b.photographer_name}`, preheader: `Your ${gbp(pay.amount)} deposit is paid.`,
    heading: 'Your booking request is in', intro: `${esc(b.photographer_name)} will reply soon. Your deposit is held safely and refunded in full if they can’t make it.`,
    rows: [['Photographer', b.photographer_name], ['Date', nice(b.date)], ['Occasion', b.occasion], ['Package', `${b.package_name} · ${b.hours} hrs`], ['Package price', gbp(b.price)], [`Deposit paid (${pay.card_brand} •••• ${pay.card_last4})`, gbp(pay.amount)], ['Receipt', pay.reference]],
    button: { label: 'View booking', url: link('#/bookings/' + b.id) } }),
  bookingNew: b => ({ subject: `New booking: ${b.names}, ${nice(b.date)}`, preheader: 'Accept or decline from your studio.',
    heading: 'You have a new booking!', intro: `<b>${esc(b.names)}</b> wants to book you and has paid a ${gbp(b.deposit)} deposit. Please accept or decline soon.`,
    rows: [['Date', nice(b.date)], ['Occasion', b.occasion], ['Package', `${b.package_name} · ${b.hours} hrs`], ['Venue', b.venue || 'To confirm'], ['Total', gbp(b.price)], ...(b.note ? [['Note', b.note]] : [])],
    button: { label: 'Accept or decline', url: link('#/studio/bookings/' + b.id) } }),
  confirmed: b => ({ subject: `${b.photographer_name} confirmed your ${b.occasion.toLowerCase()}!`, heading: 'You’re booked!',
    intro: `Great news: ${esc(b.photographer_name)} has confirmed. The balance of ${gbp(b.price - b.deposit)} is due 2 weeks before the day, and you can pay it any time in Jubilee.`,
    rows: [['Date', nice(b.date)], ['Package', b.package_name], ['Venue', b.venue || 'To confirm'], ['Paid so far', gbp(b.deposit)], ['Balance', gbp(b.price - b.deposit)]],
    button: { label: 'Message your photographer', url: link('#/bookings/' + b.id) } }),
  declined: (b, refund) => ({ subject: `${b.photographer_name} can’t make ${nice(b.date)}`, heading: 'Sorry, that date didn’t work out',
    intro: `${esc(b.photographer_name)} isn’t available, so we’ve refunded your money in full. Lots of other photographers may be free on your date.`,
    rows: refund ? [['Refunded', gbp(refund.amount)], ['To', `${refund.card_brand} •••• ${refund.card_last4}`], ['Reference', refund.reference]] : [],
    button: { label: 'See who’s free that day', url: link('#/search?date=' + b.date + '&occasion=' + encodeURIComponent(b.occasion)) } }),
  cancelledForClient: (b, refund, by = 'client') => ({ subject: 'Your booking is cancelled', heading: 'Booking cancelled',
    intro: `${by === 'photographer' ? `Sorry, ${esc(b.photographer_name)} had to cancel your booking on ${nice(b.date)}.` : by === 'jubilee' ? `The Jubilee team cancelled your booking with ${esc(b.photographer_name)} on ${nice(b.date)}.` : `Your booking with ${esc(b.photographer_name)} on ${nice(b.date)} is cancelled.`}${refund ? ' Your payment has been refunded in full.' : ''}`,
    rows: refund ? [['Refunded', gbp(refund.amount)], ['To', `${refund.card_brand} •••• ${refund.card_last4}`], ['Reference', refund.reference]] : [] }),
  cancelledForPro: (b, by = 'client') => ({ subject: `Booking cancelled: ${b.names}, ${nice(b.date)}`, heading: 'A booking was cancelled',
    intro: `${by === 'jubilee' ? `The Jubilee team cancelled ${esc(b.names)}’s` : `${esc(b.names)} cancelled their`} ${b.package_name} booking. ${nice(b.date)} is open in your calendar again.`, button: { label: 'Open studio', url: link('#/studio') } }),
  completed: b => ({ subject: `How was your ${b.occasion.toLowerCase()} with ${b.photographer_name}?`, heading: 'We hope you love your photos',
    intro: `${esc(b.photographer_name)} marked your shoot as complete. A quick review helps others choose.`, button: { label: 'Leave a review', url: link('#/bookings/' + b.id) } }),
  balancePaid: (b, pay) => ({ subject: `Receipt: balance paid for ${nice(b.date)}`, heading: 'Paid in full', intro: `Thank you! Your booking with ${esc(b.photographer_name)} is fully paid.`,
    rows: [['Amount', gbp(pay.amount)], ['Card', `${pay.card_brand} •••• ${pay.card_last4}`], ['Total paid', gbp(b.price)], ['Receipt', pay.reference]], button: { label: 'View booking', url: link('#/bookings/' + b.id) } }),
  balanceForPro: (b, pay) => ({ subject: `${b.names} paid their balance`, heading: 'Balance received', intro: `${esc(b.names)} has paid the remaining ${gbp(pay.amount)} for ${nice(b.date)}. The booking is fully paid.`,
    button: { label: 'View booking', url: link('#/studio/bookings/' + b.id) } }),
  message: (from, body, url) => ({ subject: `New message from ${from}`, heading: `${from} sent you a message`, intro: `“${esc(body.slice(0, 400))}${body.length > 400 ? '…' : ''}”`, button: { label: 'Reply', url } }),
  review: (b, rating) => ({ subject: `${b.names} left you a ${rating}-star review`, heading: 'You have a new review', intro: `${esc(b.names)} rated their ${b.occasion.toLowerCase()} ${'★'.repeat(rating)}.`, button: { label: 'See your profile', url: link('#/p/' + b.photographer_id) } }),
  approved: () => ({ subject: 'You’re live on Jubilee!', heading: 'Your profile is approved', intro: 'Clients can now find and book you. Keep your calendar up to date so you only get bookings you can take.', button: { label: 'Open my studio', url: link('#/studio') } }),
  reset: token => ({ subject: 'Reset your Jubilee password', heading: 'Reset your password', intro: 'Someone asked to reset the password for this account. If it was you, use the button below within the next hour.',
    button: { label: 'Choose a new password', url: link('#/reset?token=' + token) }, note: 'If you didn’t ask for this, you can ignore this email and your password stays the same.' })
};

// Send a template to a user. essential emails (receipts, password reset, welcome) ignore the opt-out.
function sendEmail(userId, kind, tpl, { essential = false } = {}) {
  const u = one('SELECT id, email, name, email_notifications FROM users WHERE id = ?', userId);
  if (!u || (!essential && !u.email_notifications)) return null;
  const { html, text } = layout(tpl);
  const id = Number(run('INSERT INTO emails (user_id,to_email,subject,html,text,kind,status,created_at) VALUES (?,?,?,?,?,?,?,?)',
    u.id, u.email, tpl.subject, html, text, kind, smtpOn ? 'sending' : 'demo', Date.now()).lastInsertRowid);
  if (via) {
    deliver({ to: u.email, name: u.name, subject: tpl.subject, html, text })
      .then(() => run("UPDATE emails SET status = 'sent' WHERE id = ?", id))
      .catch(err => { run("UPDATE emails SET status = 'failed', error = ? WHERE id = ?", String(err.message).slice(0, 300), id); console.error('Email failed:', err.message); });
  }
  return id;
}

// Split "Jubilee <hello@example.com>" into a name and an address.
function parseFrom(f) { const m = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(f); return m ? { name: m[1] || 'Jubilee', email: m[2] } : { name: 'Jubilee', email: f.trim() }; }
async function apiPost(url, headers, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  if (!res.ok) { let msg = ''; try { const j = await res.json(); msg = j.message || j.error || JSON.stringify(j); } catch (e) { msg = await res.text().catch(() => ''); } throw new Error(`${res.status} ${msg}`.trim()); }
}
function deliver({ to, name, subject, html, text }) {
  const from = parseFrom(FROM);
  if (via === 'brevo') return apiPost(process.env.BREVO_API_URL || 'https://api.brevo.com/v3/smtp/email', { 'api-key': brevoKey },
    { sender: from, to: [{ email: to, name }], subject, htmlContent: html, textContent: text });
  if (via === 'resend') return apiPost(process.env.RESEND_API_URL || 'https://api.resend.com/emails', { Authorization: `Bearer ${resendKey}` },
    { from: `${from.name} <${from.email}>`, to: [to], subject, html, text });
  return transport.sendMail({ from: FROM, to: `"${name.replace(/"/g, '')}" <${to}>`, subject, html, text });
}

console.log(via ? `Emails will be sent using ${via === 'smtp' ? 'SMTP' : via === 'brevo' ? 'Brevo' : 'Resend'}.` : 'No email service set up: emails are shown in the in-app inbox only.');
module.exports = { T, sendEmail, smtpOn, APP_URL, link };

