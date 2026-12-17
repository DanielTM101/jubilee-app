// Sample data so the app is full on first run. Every demo account uses the password "jubilee123".
const fs = require('fs');
const path = require('path');
const { one, run, tx, DATA_DIR } = require('./db');

// Sample portfolio photos (free Unsplash licence, see public/sample/CREDITS.md), named <first name>-<n>.jpg.
const SAMPLES = path.join(__dirname, '..', 'public', 'sample');
const UPLOADS = path.join(DATA_DIR, 'uploads');
function addSamplePhotos(id, firstName, styles, now) {
  fs.mkdirSync(UPLOADS, { recursive: true });
  for (let n = 1; n <= 5; n++) {
    const src = path.join(SAMPLES, `${firstName}-${n}.jpg`); if (!fs.existsSync(src)) continue;
    const file = `${id}-sample-${n}.jpg`; fs.copyFileSync(src, path.join(UPLOADS, file));
    run('INSERT INTO photos (photographer_id,file,styles,created_at) VALUES (?,?,?,?)', id, file, styles.slice(0, 2).join(','), now + n);
  }
}
const { hashPassword } = require('./auth');

const DAY = 864e5;
const iso = d => d.toISOString().slice(0, 10);
const inDays = n => { const d = new Date(); d.setUTCHours(12, 0, 0, 0); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
// Sample shoots fall on the first Saturday on or after n days from now, like real weddings and services.
const onSaturday = n => { const d = new Date(); d.setUTCHours(12, 0, 0, 0); d.setUTCDate(d.getUTCDate() + n); d.setUTCDate(d.getUTCDate() + (6 - d.getUTCDay() + 7) % 7); return iso(d); };

const PHOTOGRAPHERS = [
  { name: 'Amara Okafor', styles: ['romantic', 'documentary', 'bright-airy'], email: 'amara@jubilee.test', area: 'Jewellery Quarter', hue: 262, xy: [150, 62], years: 9, reply: '1 hr', base: 450,
    occ: ['Wedding', 'Engagement', 'Thanksgiving', 'Child Dedication', 'Naming Ceremony', 'Anniversary'], bio: 'Warm, candid storytelling. I photograph the moments you didn’t know were happening, from the first look to the last dance.' },
  { name: 'James Whitfield', styles: ['editorial', 'cinematic', 'traditional'], email: 'james@jubilee.test', area: 'Edgbaston', hue: 205, xy: [118, 112], years: 12, reply: '3 hrs', base: 550,
    occ: ['Wedding', 'Engagement', 'Proposal', 'Graduation', 'Family Portraits'], bio: 'Clean, editorial portraits with a fashion edge. Calm direction so you never feel awkward in front of the camera.' },
  { name: 'Priya Sandhu', styles: ['vibrant', 'bright-airy', 'romantic'], email: 'priya@jubilee.test', area: 'Moseley', hue: 335, xy: [212, 128], years: 11, reply: '2 hrs', base: 650,
    occ: ['Wedding', 'Engagement', 'Birthday', 'Anniversary'], bio: 'Bright, colourful, joyful celebrations of every size, with lots of experience at multi-day cultural weddings.' },
  { name: 'Kofi Mensah', styles: ['documentary', 'cinematic'], email: 'kofi@jubilee.test', area: 'Digbeth', hue: 90, xy: [222, 78], years: 5, reply: '30 min', base: 300,
    occ: ['Thanksgiving', 'Engagement', 'Wedding', 'Child Dedication', 'Church Event', 'Graduation', 'Memorial Service'], bio: 'Documentary style, rich black and white and natural light. Perfect for church services and intimate days.' },
  { name: 'Grace Adeyemi', styles: ['traditional', 'vibrant', 'documentary'], email: 'grace@jubilee.test', area: 'Harborne', hue: 265, xy: [62, 98], years: 7, reply: '1 hr', base: 380,
    occ: ['Thanksgiving', 'Wedding', 'Child Dedication', 'Naming Ceremony', 'Church Event', 'Family Portraits'], bio: 'Child dedications, naming ceremonies, thanksgivings and family gatherings. I know when to step in and when to blend into the pews.' },
  { name: 'Tom Reilly', styles: ['bright-airy', 'romantic'], email: 'tom@jubilee.test', area: 'Sutton Coldfield', hue: 165, xy: [262, 26], years: 4, reply: '4 hrs', base: 250,
    occ: ['Engagement', 'Wedding', 'Proposal', 'Graduation', 'Birthday', 'Family Portraits'], bio: 'Golden-hour engagement shoots, surprise proposals, graduations and relaxed, fun weddings.' }
];
const TIERS = [
  { name: 'Basic', mult: 1, hours: 2, photos: 100, e: 0, s: 0, a: 0, days: 21 },
  { name: 'Standard', mult: 2.2, hours: 6, photos: 350, e: 1, s: 0, a: 0, days: 28 },
  { name: 'Full Day', mult: 3.6, hours: 10, photos: 600, e: 1, s: 1, a: 1, days: 35 }
];
const COUPLES = [
  { name: 'Chiamaka & Kwame', email: 'chiamaka@jubilee.test' },
  { name: 'Funmi & David', email: 'funmi@jubilee.test' },
  { name: 'Chidi & Esther', email: 'chidi@jubilee.test' },
  { name: 'Aisha & Ravi', email: 'aisha@jubilee.test' },
  { name: 'The Boateng family', email: 'boateng@jubilee.test' }
];
const REVIEWS = [
  ['Adaeze & Tunde', 'Wedding', 5, 'Calm on a chaotic day, and the photos made my mum cry happy tears.'],
  ['Sarah & Joel', 'Engagement', 5, 'Booked in two minutes. The gallery arrived early and every shot was a keeper.'],
  ['The Asante family', 'Thanksgiving', 5, 'Captured the whole service and the dancing after. Worth every penny.'],
  ['Mo & Hannah', 'Wedding', 4, 'Lovely photos and very professional. Gallery took a few days longer than promised.'],
  ['Bisi & Femi', 'Engagement', 5, 'Made us feel so relaxed. We’ve already booked the wedding.'],
  ['The Ofori family', 'Child Dedication', 5, 'Beautiful photos of our son’s dedication, and so respectful during the service.'],
  ['Kemi O.', 'Graduation', 5, 'Fun, quick and the campus shots came out amazing.']
];

function seed() {
  if (one('SELECT COUNT(*) n FROM users').n > 0) return false;
  const now = Date.now();
  const pw = () => hashPassword('jubilee123');
  const addUser = (name, email, role) => { const { hash, salt } = pw();
    return Number(run('INSERT INTO users (email,pass_hash,salt,name,role,created_at) VALUES (?,?,?,?,?,?)', email, hash, salt, name, role, now).lastInsertRowid); };

  tx(() => {
    addUser('Jubilee Admin', 'admin@jubilee.test', 'admin');
    const pros = PHOTOGRAPHERS.map((p, i) => {
      const id = addUser(p.name, p.email, 'photographer');
      run(`INSERT INTO photographers (user_id,area,bio,years,reply_time,hue,map_x,map_y,approved) VALUES (?,?,?,?,?,?,?,?,1)`,
        id, p.area, p.bio, p.years, p.reply, p.hue, p.xy[0], p.xy[1]);
      p.occ.forEach(o => run('INSERT INTO photographer_occasions VALUES (?,?)', id, o));
      p.styles.forEach((st, k) => run('INSERT INTO photographer_styles (photographer_id, style, signature) VALUES (?,?,?)', id, st, k === 0 ? 1 : 0));
      addSamplePhotos(id, p.name.split(' ')[0].toLowerCase(), p.styles, now);
      const pk = TIERS.map((t, k) => Number(run(`INSERT INTO packages (photographer_id,name,price,hours,photos,engagement_shoot,second_shooter,album,delivery_days,sort)
        VALUES (?,?,?,?,?,?,?,?,?,?)`, id, t.name, Math.round(p.base * t.mult / 25) * 25, t.hours, t.photos, t.e, t.s, t.a, t.days, k).lastInsertRowid));
      // a few blocked days each
      [3, 9, 16, 22, 31, 44, 52].forEach(d => run('INSERT OR IGNORE INTO blocked_dates VALUES (?,?)', id, inDays(d + i * 2)));
      // reviews
      REVIEWS.forEach((r, k) => { if (p.occ.includes(r[1]) && (k + i) % 7 < 5) run(`INSERT INTO reviews (photographer_id,author_name,occasion,rating,body,created_at) VALUES (?,?,?,?,?,?)`,
        id, r[0], r[1], r[2], r[3], now - (k + 3) * 9 * DAY); });
      return { id, pk, ...p };
    });
    // A photographer awaiting approval, to show the admin panel.
    const nid = addUser('Daniel Eze', 'daniel@jubilee.test', 'photographer');
    run(`INSERT INTO photographers (user_id,area,bio,years,reply_time,hue,map_x,map_y,approved) VALUES (?,?,?,?,?,?,?,?,0)`,
      nid, 'Erdington', 'New to Jubilee. Weddings and portraits across north Birmingham.', 2, '2 hrs', 20, 230, 40);
    run('INSERT INTO photographer_occasions VALUES (?,?)', nid, 'Wedding');
    run('INSERT INTO photographer_styles (photographer_id, style, signature) VALUES (?,?,1)', nid, 'traditional');
    addSamplePhotos(nid, 'daniel', ['traditional'], now);
    TIERS.forEach((t, k) => run(`INSERT INTO packages (photographer_id,name,price,hours,photos,engagement_shoot,second_shooter,album,delivery_days,sort) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      nid, t.name, Math.round(220 * t.mult / 25) * 25, t.hours, t.photos, t.e, t.s, t.a, t.days, k));

    const couples = COUPLES.map(c => ({ id: addUser(c.name, c.email, 'couple'), ...c }));
    const book = (c, p, tier, days, occ, venue, status, agoHrs, note = '') => {
      const t = TIERS[tier], price = Math.round(p.base * t.mult / 25) * 25, created = now - agoHrs * 36e5;
      const id = Number(run(`INSERT INTO bookings (couple_id,photographer_id,package_id,package_name,hours,price,deposit,date,occasion,names,venue,note,status,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, c.id, p.id, p.pk[tier], t.name, t.hours, price, Math.round(price * .2), onSaturday(days), occ, c.name, venue, note, status, created, created).lastInsertRowid);
      // Sample payments: every booking paid its deposit; completed ones paid in full.
      const pay = (kind, amount, at) => run(`INSERT INTO payments (booking_id,user_id,kind,amount,status,card_brand,card_last4,reference,created_at) VALUES (?,?,?,?,'succeeded','Visa','4242',?,?)`,
        id, c.id, kind, amount, 'JUB-SEED' + id + kind[0].toUpperCase(), at);
      pay('deposit', Math.round(price * .2), created);
      if (status === 'completed') pay('balance', price - Math.round(price * .2), created + 30 * DAY);
      return id;
    };
    const [amara, , priya, kofi, grace] = pros;
    const [, funmi, chidi, aisha, boateng] = couples;
    book(funmi, amara, 2, 40, 'Wedding', 'St Paul’s Church, Jewellery Quarter', 'confirmed', 220);
    book(boateng, amara, 0, 12, 'Thanksgiving', 'Harvest Chapel, Handsworth', 'confirmed', 100);
    const b3 = book(chidi, amara, 1, 25, 'Engagement', 'Cannon Hill Park', 'pending', 5, 'Sunset shoot if possible, we’ll bring the dog!');
    book(aisha, priya, 2, 60, 'Wedding', 'Edgbaston Park Hotel', 'confirmed', 150);
    book(boateng, kofi, 1, 18, 'Thanksgiving', 'Church of God, Aston', 'pending', 20);
    book(funmi, grace, 0, -20, 'Thanksgiving', 'New Life Centre, Harborne', 'completed', 900);
    run('INSERT INTO messages (booking_id,sender_id,body,created_at) VALUES (?,?,?,?)', b3, chidi.id, 'Hi Amara! Is golden hour around 4pm in January?', now - 4.5 * 36e5);
  });
  return true;
}

module.exports = { seed };
