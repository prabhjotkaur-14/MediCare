// npm run seed         -> create default admin/doctor if missing
// npm run seed:reset   -> also reset their passwords to the values in .env
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const { ensureDefaultUsers } = require('./seed');

(async () => {
  try {
    await connectDB();
    await ensureDefaultUsers({ reset: process.argv.includes('--reset') });
    console.log('Seed finished.');
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
})();
