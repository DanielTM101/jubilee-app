// npm run reset: deletes the database and uploaded photos so the next start re-creates the sample data.
const fs = require('fs');
const path = require('path');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.rmSync(DATA_DIR, { recursive: true, force: true });
console.log('Database cleared. Run "npm start" to recreate the sample data.');
