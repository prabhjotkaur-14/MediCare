const mongoose = require("mongoose");

/**
 * A doctor belongs to exactly one department. Keeping this in its own
 * collection (instead of hardcoding DOCTORS_BY_DEPARTMENT in the frontend)
 * means doctors can be added/removed from a future admin/doctor dashboard
 * without touching Page 3's code.
 */
const doctorSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  department: { type: String, required: true, trim: true },
  email: { type: String, lowercase: true, trim: true, default: '' },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  active: { type: Boolean, default: true },
  phone: { type: String, trim: true, default: '' },
  shift: { type: String, default: 'Morning' },
  status: { type: String, default: 'Available' }
});

doctorSchema.index({ department: 1, active: 1 });

module.exports = mongoose.model("Doctor", doctorSchema);
