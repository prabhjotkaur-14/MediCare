const bcrypt = require('bcryptjs');
const User = require('./models/User');

function defaults() {
  return [
    {
      role: 'admin',
      name: process.env.ADMIN_NAME || 'Hospital Admin',
      email: (process.env.ADMIN_EMAIL || 'admin@medicare.com').trim().toLowerCase(),
      password: process.env.ADMIN_PASSWORD || 'admin123'
    },
    {
      role: 'doctor',
      name: process.env.DOCTOR_NAME || 'Dr. Sharma',
      email: (process.env.DOCTOR_EMAIL || 'doctor@medicare.com').trim().toLowerCase(),
      password: process.env.DOCTOR_PASSWORD || 'doctor123'
    }
  ];
}

// Creates the default admin + doctor accounts if they do not exist.
// reset=true also resets their password back to the value in .env.
async function ensureDefaultUsers({ reset = false, log = console.log } = {}) {
  for (const acc of defaults()) {
    const existing = await User.findOne({ email: acc.email });
    if (existing && !reset) {
      // Migrate the bundled demo doctor name so doctor bookings match the
      // seeded Doctor directory without changing custom doctor accounts.
      if (acc.role === 'doctor' && existing.name === 'Dr. John Smith' && acc.name === 'Dr. Sharma') {
        existing.name = acc.name;
        await existing.save();
      }
      continue;
    }
    const hash = await bcrypt.hash(acc.password, 10);
    if (existing) {
      existing.password = hash;
      existing.role = acc.role;
      existing.name = acc.name;
      await existing.save();
      log(`🔑 ${acc.role} password reset: ${acc.email} / ${acc.password}`);
    } else {
      await User.create({ name: acc.name, email: acc.email, password: hash, role: acc.role });
      log(`👤 ${acc.role} account created: ${acc.email} / ${acc.password}`);
    }
  }
}

module.exports = { ensureDefaultUsers };
