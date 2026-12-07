const express = require('express');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const Upload = require('../models/Upload');
const { requireAuth } = require('../middleware/auth');
const { upload, UPLOADS } = require('../middleware/upload');

const router = express.Router();
const toJSON = u => ({ id: String(u._id), originalName: u.originalName, filename: u.filename, mimetype: u.mimetype, size: u.size, url: u.url, createdAt: u.createdAt });

// POST /api/uploads  (multipart/form-data, field name "file")
router.post('/uploads', requireAuth('admin'), upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Choose a file first.' });
  const doc = await Upload.create({
    originalName: path.basename(req.file.originalname),
    filename: req.file.filename,
    mimetype: req.file.mimetype,
    size: req.file.size,
    url: `/uploads/${req.file.filename}`,
    uploadedBy: req.user.id
  });
  res.status(201).json({ message: 'File uploaded.', upload: toJSON(doc) });
});

router.get('/uploads', requireAuth('admin'), async (_req, res) => {
  const list = await Upload.find({}).sort({ createdAt: -1 }).lean();
  res.json({ uploads: list.map(toJSON) });
});

router.delete('/uploads/:id', requireAuth('admin'), async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid id.' });
  const doc = await Upload.findByIdAndDelete(req.params.id);
  if (!doc) return res.status(404).json({ message: 'File not found.' });
  fs.promises.unlink(path.join(UPLOADS, path.basename(doc.filename))).catch(() => {});
  res.json({ message: 'File deleted.' });
});

module.exports = router;
