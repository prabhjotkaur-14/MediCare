const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  patientUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  patientName: { type: String, required: true },
  items: [{ medicineId: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine' }, name: String, quantity: Number, unitPrice: Number }],
  total: { type: Number, required: true },
  status: { type: String, enum: ['Placed','Preparing','Ready','Collected','Cancelled'], default: 'Placed' }
}, { timestamps: true });
module.exports = mongoose.model('PharmacyOrder', schema);
