const multer = require("multer");
const path = require("path");
const fs = require("fs");

const UPLOAD_DIR = path.join(__dirname, "..", "..", "uploads", "appointments");
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
]);

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, UPLOAD_DIR);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);
    const safeName = Date.now() + "_" + Math.random().toString(36).slice(2, 8) + ext;
    cb(null, safeName);
  }
});

function fileFilter(req, file, cb) {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(new Error("Only JPG, PNG, WEBP or PDF files are allowed."));
  }
  cb(null, true);
}

/**
 * Optional supporting-document upload for Page 3 (e.g. ID proof, a referral
 * letter, a prior prescription). Capped at 5MB, single file, field name
 * "document". Booking still succeeds without a file — this is additive,
 * not a required part of the flow.
 */
const uploadAppointmentDocument = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }
}).single("document");

module.exports = { uploadAppointmentDocument, UPLOAD_DIR };
