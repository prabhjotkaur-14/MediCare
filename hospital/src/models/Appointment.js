const mongoose = require("mongoose");

/**
 * One document per booked appointment. This is the server-side replacement
 * for the old "queueless_appointments" LocalStorage array — the same data,
 * but now shared across every patient/device instead of living in one
 * browser only.
 */
const appointmentSchema = new mongoose.Schema({
  patientName: { type: String, required: true, trim: true },
  patientUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
  department: { type: String, required: true },
  doctor: { type: String, required: true },
  doctorUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  doctorEmail: { type: String, lowercase: true, trim: true, default: '', index: true },
  date: { type: String, required: true },   // "YYYY-MM-DD"
  time: { type: String, required: true },   // "hh:mm AM/PM" or "Immediate" for Emergency
  priority: { type: String, enum: ["Normal", "Emergency"], default: "Normal" },

  token: { type: String, required: true },       // "A-021"
  tokenNumber: { type: Number, required: true }, // 21

  // Optional supporting document (ID proof, referral letter, prior
  // prescription, etc.) uploaded via Multer at booking time.
  attachment: {
    originalName: String,
    storedName: String,
    mimeType: String,
    sizeBytes: Number
  },

  cancelled: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

// A doctor can't have two active (non-cancelled) appointments in the same
// slot — this is what the database-level conflict check relies on.
appointmentSchema.index(
  { department: 1, doctor: 1, date: 1, time: 1 },
  { unique: true, partialFilterExpression: { cancelled: false, priority: "Normal" } }
);

appointmentSchema.index({ department: 1, doctor: 1, date: 1 });

module.exports = mongoose.model("Appointment", appointmentSchema);
