const mongoose = require('mongoose');

// Metadata of files uploaded with Multer (the file itself is in the uploads/ folder).
const uploadSchema = new mongoose.Schema({
  originalName: String,
  filename: { type: String, required: true },
  mimetype: String,
  size: Number,
  url: String,
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('Upload', uploadSchema);
