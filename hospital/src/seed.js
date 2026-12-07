/**
 * Seeds the Doctor collection with the same department -> doctors mapping
 * the original LocalStorage prototype had hardcoded in book-appointment.js.
 * Run once after connecting to a fresh database: `npm run seed`.
 * Safe to re-run — it clears and re-inserts rather than duplicating.
 */
require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const Doctor = require("./models/Doctor");

const DOCTORS_BY_DEPARTMENT = {
  "Cardiology": ["Dr. Sharma", "Dr. Kapoor"],
  "General Medicine": ["Dr. Iyer", "Dr. Bansal"],
  "Orthopedics": ["Dr. Rathi", "Dr. Suresh"],
  "Dermatology": ["Dr. Nanda", "Dr. Bhatt"],
  "Pediatrics": ["Dr. Verma", "Dr. Kaur"]
};

async function seed() {
  await connectDB();

  const docs = [];
  for (const [department, names] of Object.entries(DOCTORS_BY_DEPARTMENT)) {
    for (const name of names) {
      docs.push({ name, department, active: true });
    }
  }

  await Doctor.deleteMany({});
  await Doctor.insertMany(docs);

  console.log("Seeded " + docs.length + " doctors across " + Object.keys(DOCTORS_BY_DEPARTMENT).length + " departments.");
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
