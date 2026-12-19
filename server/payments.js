// Test-mode payments. Works like a real card processor (validation, declines, refunds, receipts)
// but never moves money. Full card numbers are never stored: only the brand and last 4 digits.
// Swap charge() and refundBooking() for Stripe calls to take real payments later.
const crypto = require('crypto');
const { one, all, run } = require('./db');

// Special test numbers, like Stripe's.
const TEST_CARDS = {
  '4000000000000002': 'Your card was declined. Try a different card.',
  '4000000000009995': 'Your card has insufficient funds.',
  '4000000000000069': 'Your card has expired.'
};

function luhn(num) {
  let sum = 0, dbl = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = Number(num[i]);
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d; dbl = !dbl;
  }
  return sum % 10 === 0;
}
const brandOf = n => /^4/.test(n) ? 'Visa' : /^(5[1-5]|2[2-7])/.test(n) ? 'Mastercard' : /^3[47]/.test(n) ? 'Amex' : 'Card';

// Returns { ok: true, brand, last4 } or { ok: false, error }.
function checkCard(card = {}) {
  const number = String(card.number || '').replace(/\D/g, '');
  const name = String(card.name || '').trim();
  const [mm, yy] = String(card.exp || '').split('/').map(s => Number(s.trim()));
  const cvc = String(card.cvc || '').trim();
  if (name.length < 2) return { ok: false, error: 'Enter the name on the card.' };
  if (number.length < 13 || number.length > 19 || !luhn(number)) return { ok: false, error: 'That card number isn’t valid. In test mode, use 4242 4242 4242 4242.' };
  if (!mm || mm < 1 || mm > 12 || !yy) return { ok: false, error: 'Enter the expiry date as MM/YY.' };
  const exp = new Date(2000 + yy, mm, 0, 23, 59);
  if (exp < new Date()) return { ok: false, error: 'That card has expired.' };
  if (!/^\d{3,4}$/.test(cvc)) return { ok: false, error: 'Enter the 3 or 4 digit security code.' };
  if (TEST_CARDS[number]) return { ok: false, error: TEST_CARDS[number] };
  return { ok: true, brand: brandOf(number), last4: number.slice(-4) };
}

const ref = () => 'JUB-' + crypto.randomBytes(4).toString('hex').toUpperCase();

function charge({ bookingId, userId, kind, amount, card }) {
  const id = Number(run(`INSERT INTO payments (booking_id,user_id,kind,amount,status,card_brand,card_last4,reference,created_at)
    VALUES (?,?,?,?, 'succeeded', ?,?,?,?)`, bookingId, userId, kind, amount, card.brand, card.last4, ref(), Date.now()).lastInsertRowid);
  return one('SELECT * FROM payments WHERE id = ?', id);
}

// Refund everything paid on a booking. Returns the refund row, or null if nothing was paid.
function refundBooking(bookingId) {
  const paid = all("SELECT * FROM payments WHERE booking_id = ? AND kind IN ('deposit','balance') AND status = 'succeeded'", bookingId);
  if (!paid.length) return null;
  const amount = paid.reduce((s, p) => s + p.amount, 0);
  run("UPDATE payments SET status = 'refunded' WHERE booking_id = ? AND kind IN ('deposit','balance') AND status = 'succeeded'", bookingId);
  const last = paid[paid.length - 1];
  const id = Number(run(`INSERT INTO payments (booking_id,user_id,kind,amount,status,card_brand,card_last4,reference,created_at)
    VALUES (?,?, 'refund', ?, 'succeeded', ?,?,?,?)`, bookingId, last.user_id, amount, last.card_brand, last.card_last4, ref(), Date.now()).lastInsertRowid);
  return one('SELECT * FROM payments WHERE id = ?', id);
}

const paymentsFor = bookingId => all('SELECT id, kind, amount, status, card_brand, card_last4, reference, created_at FROM payments WHERE booking_id = ? ORDER BY id', bookingId);
function paidSoFar(bookingId) {
  return all("SELECT amount FROM payments WHERE booking_id = ? AND kind IN ('deposit','balance') AND status = 'succeeded'", bookingId).reduce((s, p) => s + p.amount, 0);
}

// Jubilee keeps 10% of what the client pays on each accepted booking; the photographer gets the rest.
// Worked out booking by booking, so admin and photographer totals always add up to what was paid.
const FEE_RATE = 0.1;
const feeOn = paid => Math.round(paid * FEE_RATE);
// Totals for one photographer, or the whole platform if no id is given. Pending deposits aren't earned yet.
function earnings(photographerId = null) {
  return all(`SELECT SUM(p.amount) paid FROM payments p JOIN bookings b ON b.id = p.booking_id
    WHERE b.status IN ('confirmed','completed') AND p.kind IN ('deposit','balance') AND p.status = 'succeeded'
    AND (? IS NULL OR b.photographer_id = ?) GROUP BY b.id`, photographerId, photographerId)
    .reduce((t, { paid }) => ({ jubilee: t.jubilee + feeOn(paid), photographer: t.photographer + paid - feeOn(paid) }), { jubilee: 0, photographer: 0 });
}

module.exports = { checkCard, charge, refundBooking, paymentsFor, paidSoFar, earnings };
