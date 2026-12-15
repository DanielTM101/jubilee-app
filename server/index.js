// Jubilee server: serves the website from /public and the JSON API from /api.
if (!process.env.APP_URL && process.env.RENDER_EXTERNAL_URL) process.env.APP_URL = process.env.RENDER_EXTERNAL_URL; // Render sets this for you
const express = require('express');
const path = require('path');
const { DATA_DIR } = require('./db');
const { loadUser } = require('./auth');
const { seed } = require('./seed');
const { api, calendarFeed } = require('./api');
const { startAutoSync } = require('./calsync');

if (seed()) console.log('Created the database with sample photographers, couples and bookings.');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // behind Render's https proxy
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN' });
  next();
});
app.use(express.json({ limit: '12mb' }));
app.use(loadUser);
app.get('/cal/:token.ics', calendarFeed);
app.use('/api', api);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use('/uploads', express.static(path.join(DATA_DIR, 'uploads'), { maxAge: '7d' }));
app.use(express.static(path.join(__dirname, '..', 'public'), { extensions: ['html'] }));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));
app.use((err, req, res, _next) => { console.error(err); res.status(500).json({ error: 'Something went wrong on our side. Please try again.' }); });

startAutoSync();
const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, () => console.log(`Jubilee is running at http://localhost:${PORT}`));
