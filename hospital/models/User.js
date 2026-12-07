const mongoose = require('mongoose');

// One collection for every login account: admin, doctor and patient.
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 200 },
  phone: { type: String, trim: true, maxlength: 20, default: '' },
  department: { type: String, trim: true, default: '' },
  profileImage: { type: String, default: '' },
  password: { type: String, required: true, select: false }, // bcrypt hash, never plain text
  role: { type: String, enum: ['admin', 'doctor', 'patient'], default: 'patient', index: true }
}, { timestamps: true });

userSchema.methods.toPublic = function toPublic() {
  return { id: String(this._id), name: this.name, email: this.email, phone: this.phone, department: this.department, profileImage: this.profileImage, role: this.role };
};

module.exports = mongoose.model('User', userSchema);
