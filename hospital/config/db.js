const mongoose = require('mongoose');

// 127.0.0.1 instead of "localhost": on Windows, Node 18+ resolves localhost to IPv6 (::1)
// while MongoDB listens on IPv4 by default, which causes ECONNREFUSED.
const DEFAULT_URI = 'mongodb://127.0.0.1:27017/queueless_hospital';

async function connectDB() {
  const uri = (process.env.MONGO_URI || DEFAULT_URI).trim();
  const safeUri = uri.replace(/\/\/([^:@/]+):([^@/]+)@/, '//$1:****@');
  console.log(`Connecting to MongoDB: ${safeUri}`);
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  } catch (err) {
    console.error('\n❌ Could not connect to MongoDB.');
    if (/ECONNREFUSED|Server selection timed out/i.test(err.message) && uri.includes('127.0.0.1')) {
      console.error('   Local MongoDB is not running. On Windows open PowerShell as Administrator and run:');
      console.error('       net start MongoDB');
      console.error('   (or install "MongoDB Community Server" with "Install as a Service" ticked).');
    } else if (/auth/i.test(err.message)) {
      console.error('   Username/password in MONGO_URI is wrong (Atlas: Database Access > user).');
    } else if (uri.startsWith('mongodb+srv')) {
      console.error('   Atlas: check the URI and add your IP in Network Access (or 0.0.0.0/0 for testing).');
    }
    console.error(`   Details: ${err.message}\n`);
    throw err;
  }
  console.log(`✅ MongoDB connected (database: ${mongoose.connection.name})`);
}

module.exports = { connectDB };
