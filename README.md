# Jubilee

**Booking a photographer should be as easy as booking a taxi.**

Jubilee is a full-stack web app where individuals, couples and families find, compare and book photographers in Birmingham for weddings, engagements, proposals, thanksgivings, child dedications, naming ceremonies, graduations, birthdays, anniversaries, family portraits, church events and memorial services. Photographers choose the set-price packages they offer, manage their availability and get bookings live on their dashboard.

Built for the Faith Builders hackathon.

---

## Run it on your laptop (5 minutes)

1. Install **Node.js 22.13 or newer** from https://nodejs.org (the "LTS" download is fine).
2. Open a terminal in this folder and run:

   ```bash
   npm install
   npm start
   ```

3. Open **http://localhost:3000**

The first start creates the database (`data/jubilee.db`) and fills it with sample photographers, couples, bookings and reviews. Nothing else needs installing: the database is SQLite, which is built into Node.

### Demo accounts

All demo accounts use the password **`jubilee123`**. The login page also has one-tap buttons for these.

| Who | Email | What they see |
|---|---|---|
| Client (couple) | `chiamaka@jubilee.test` | Search, profiles, booking, My bookings, chat, reviews, favourites |
| Photographer | `amara@jubilee.test` | Studio: bookings, packages, calendar, portfolio, profile |
| Admin | `admin@jubilee.test` | Platform stats, approve photographers, all bookings and users |

Other photographers: `james@`, `priya@`, `kofi@`, `grace@`, `tom@` (all `@jubilee.test`). `daniel@jubilee.test` is a new photographer waiting for admin approval.

### Start again with fresh sample data

```bash
npm run reset
npm start
```

### Use your phone in the demo

With `npm start` running, phones on the **same Wi-Fi** can open `http://YOUR-LAPTOP-IP:3000`. To find your IP, run `ipconfig` on Windows (look for "IPv4 Address") or `ipconfig getifaddr en0` on a Mac. Allow Node through the firewall if Windows asks.

---

## The demo moment

1. On the laptop (projector), log in as **Amara** → Studio.
2. On your phone, log in as **Chiamaka & Kwame** → pick *Wedding* and a date → Amara → compare packages → pick a date → Book → pay the (simulated) deposit.
3. The booking appears live on Amara's dashboard with a chime and notification.
4. Amara taps **Accept**, and Chiamaka's phone shows "Amara confirmed your wedding!". They can chat straight away.
5. Chiamaka taps **Pay balance** and pays the rest. Receipts land in the email inbox for both of them.

---

## Payments (test mode)

Checkout works like a real card payment (card validation, declines, receipts, refunds) but **no money moves** and full card numbers are never stored, only the brand and last 4 digits.

| Test card | Result |
|---|---|
| `4242 4242 4242 4242` | Payment succeeds |
| `4000 0000 0000 0002` | Card declined |
| `4000 0000 0000 9995` | Insufficient funds |

Use any future expiry date (e.g. `12/29`) and any 3-digit code. The checkout also has one-tap buttons for these.

- Couples pay a **20% deposit** to book, then the **balance** once the photographer confirms.
- If the photographer declines or the couple cancels, **everything paid is refunded automatically**.
- Jubilee keeps **10% of what the client pays** on each accepted booking and the photographer gets the other 90%. Admins see the split for every booking.
- Every payment has a receipt with a reference number. Photographers see what they've earned after Jubilee's 10% fee; admins see every payment.
- All payment logic is in `server/payments.js`. To take real money later, replace `charge()` and `refundBooking()` with Stripe calls.

## Email notifications

Jubilee emails people at every step: welcome, booking request and receipt, new booking (photographer), confirmed, declined + refund, cancelled, balance paid, new message (at most one email per conversation every 10 minutes), shoot completed with a review request, new review, profile approved, and password reset.

- **Without any setup**, emails are saved and shown in each person's **Email inbox** (account menu → Email inbox). Admins can see everyone's emails under Admin → Emails. That's ideal for the demo.
- **To send real emails**, set `BREVO_API_KEY` and `MAIL_FROM` (a sender verified in Brevo). On Render, add them under Environment; on your laptop, put them in `.env` (see `.env.example`). Resend (`RESEND_API_KEY`) and normal SMTP also work, but **Render's free plan blocks SMTP**, so use Brevo or Resend there. Admin → Emails shows whether each one was sent or failed.
- People can turn notification emails off in **Settings**. Receipts and password resets are always sent.
- **Forgot password:** the login page has a "Forgot password?" link that emails a one-hour reset link. Without an email server, the reset link is shown on screen so you can still demo it.

---

## Features

**Occasions**
- 12 occasions, from weddings and child dedications to graduations and memorial services. Photographers tick which ones they cover, and couples filter by them.
- To add or rename occasions, edit the list in `server/occasions.js` and restart. The website picks it up automatically.

**Vibe Match**
- Couples who know the look they love but not the words for it tap illustrated style cards (Bright & airy, Cinematic, Editorial, Traditional, Documentary, Romantic, Vibrant & colourful) and/or upload inspiration photos.
- Uploaded photos are analysed in the browser (brightness, contrast, saturation, warmth, teal-and-orange grading) to guess their style. The photos never leave the device.
- Photographers tag up to 4 styles with one signature style (Studio → Profile), and every portfolio photo is auto-tagged on upload (they can correct the tags).
- The match score is 100% for a signature style, 80% for another tagged style, plus up to 20% for portfolio photos in that style, averaged over the styles the couple wants. Results show "92% match" and the styles that matched. Search also has style filters.
- For the hackathon this is a transparent, rules-based stand-in for AI. Swap `analyzeImage()` in `public/app.js` for a vision model later.

**Calendar sync**
- **Export:** every user gets a private calendar link (Studio → Calendar for photographers, My bookings for couples). Subscribe in Google Calendar, Apple Calendar or Outlook and bookings appear there and stay up to date. Pending requests show as "[Pending]". "Make a new link" revokes the old one.
- **Import:** photographers paste their Google/Outlook/iCloud iCal address (or upload an .ics file). Every day with an event there is blocked on Jubilee automatically and re-checked every 30 minutes. Events marked "free" are ignored.
- **Add to calendar:** every booking has a button that downloads an .ics file.
- Google Calendar can only subscribe once Jubilee is online (it can't reach `localhost`). The .ics downloads and file import work locally.

**Couples**
- Date-first search: see who is actually free on your day, on a map and in a list
- Filters: occasion, date, area, max price, rating, "only show who's free", text search, sort
- Photographer profiles: portfolio gallery, reviews, side-by-side package comparison
- Booking with availability calendar, 20% deposit (simulated payment) and double-booking protection
- My bookings: live status timeline, cancel, chat with the photographer, review after the shoot
- Favourites

**Photographers**
- Studio dashboard with live new-booking alerts, stats, accept, decline and mark complete
- Package editor: add, edit, delete, switch packages on/off, set prices, hours, photos and extras
- Availability calendar: tap to block days; bookings show on the calendar
- Portfolio photo upload (drag and drop, resized automatically)
- Public profile editor (area, bio, experience, reply time, occasions)

**Admin**
- Platform stats including total booked value and Jubilee's 10% from confirmed bookings, with the split shown on each booking
- Approve or hide photographers; see all bookings and users

**Everyone**
- Email/password accounts with secure sessions and forgot-password reset by email
- Test-mode card payments with receipts and automatic refunds
- Email notifications (demo inbox, or real sending via SMTP)
- Live updates (Server-Sent Events) and a notification bell
- Light, dark or match-your-device theme, plus five accent colours (Settings)
- Responsive: a full website on laptops and an app-style layout with a bottom tab bar on phones; installable to a phone's home screen

---

## How it's built

```
jubilee-app/
├── server/
│   ├── index.js   Express server: serves the site and the API
│   ├── db.js      SQLite schema (node:sqlite, built into Node)
│   ├── auth.js    Password hashing (scrypt), sessions, role checks
│   ├── occasions.js The list of bookable occasions
│   ├── styles.js  Vibe Match photography styles
│   ├── calsync.js iCal export (feeds) and import (busy days)
│   ├── api.js     All /api routes + live events
│   ├── payments.js Test-mode card payments, refunds, receipts
│   ├── mailer.js  Email templates and sending (SMTP via nodemailer)
│   ├── seed.js    Sample data
│   └── reset.js   Wipes the database
├── public/
│   ├── index.html App shell
│   ├── app.js     Front end (hash-routed single-page app, no framework)
│   ├── styles.css Design system and themes
│   ├── manifest.json, icon.svg
└── data/          Created on first run: jubilee.db and uploaded photos
```

- **Backend:** Node.js + Express, plus nodemailer for email.
- **Database:** SQLite with tables for users, sessions, photographers, occasions, packages, photos, blocked dates, bookings, messages, reviews, favourites and notifications. Also payments, emails and password resets. A unique index stops two live bookings on the same photographer and day.
- **Auth:** scrypt-hashed passwords, random session tokens in an httpOnly cookie, role-based access (couple, photographer, admin).
- **Live updates:** Server-Sent Events push new bookings, status changes, messages and notifications to the right users.

### Main API routes

| Method | Route | Who |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | anyone |
| GET | `/api/photographers?occasion=&date=&area=&maxPrice=&minRating=&onlyFree=&sort=&q=` | anyone |
| GET | `/api/photographers/:id` | anyone |
| POST | `/api/bookings` `{…, card}` | couple (charges the deposit) |
| GET | `/api/bookings`, `/api/bookings/:id` | the couple, photographer or admin |
| PATCH | `/api/bookings/:id` `{action: confirm \| decline \| complete \| cancel}` | depends on role |
| POST | `/api/bookings/:id/pay` `{card}` | couple (balance) |
| POST | `/api/bookings/:id/messages`, `/api/bookings/:id/review` | booking parties |
| POST | `/api/auth/forgot`, `/api/auth/reset` | anyone |
| GET | `/api/emails`, `/api/emails/:id` | logged in (own inbox; admin sees all) |
| POST/DELETE | `/api/favourites/:id` | logged in |
| GET/PUT/POST/DELETE | `/api/studio/...` (profile, packages, calendar, photos) | photographer |
| GET/PATCH | `/api/admin/...` | admin |
| GET | `/api/photographers?styles=romantic,bright-airy` | anyone (Vibe Match scores) |
| GET | `/cal/<token>.ics` | private calendar feed |
| GET | `/api/calendar`, POST `/api/calendar/reset`, GET `/api/bookings/:id/ics` | logged in |
| POST/DELETE | `/api/studio/calendar/import` `{url}` or `{ics}` | photographer |
| GET | `/api/events` (live stream) | logged in |

---

## Put it online

Any host that runs Node works, for example **Render** or **Railway**:

- Build command: `npm install`
- Start command: `npm start`
- Set `NODE_ENV=production` (makes the login cookie HTTPS-only), `APP_URL` to your site's address, and your SMTP settings from `.env.example` as environment variables.
- To keep data between deploys, attach a persistent disk/volume and set `DATA_DIR` to its path (e.g. `/data`). Without one, the sample data is recreated whenever the server restarts.

---

## Ideas for what's next

- Real payments with Stripe (swap out `server/payments.js`) and payouts to photographers with Stripe Connect
- SMS/WhatsApp notifications
- More cities with a real map (e.g. Leaflet + OpenStreetMap)
- Gallery delivery inside Jubilee after the shoot

*Sample photographers, reviews and bookings are made up for the demo. Payments are in test mode; no money is taken.*
