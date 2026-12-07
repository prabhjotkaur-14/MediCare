const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

const UPLOADS = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });

const MAX_MB = Number(process.env.MAX_UPLOAD_MB || 5);
const ALLOWED = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf']
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS),
  // Random file name so users cannot overwrite each other's files or use path tricks.
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`)
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED[file.mimetype] || !ALLOWED[file.mimetype].includes(ext)) {
      const err = new Error('Only JPG, PNG, WEBP or PDF files are allowed.');
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  }
});

module.exports = { upload, UPLOADS, MAX_MB };
