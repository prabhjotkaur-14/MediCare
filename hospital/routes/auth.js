const express = require('express');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const Doctor = require('../src/models/Doctor');
const { DEPARTMENTS } = require('../src/utils/queueLogic');
const { signToken, setAuthCookie, clearAuthCookie, requireAuth } = require('../middleware/auth');

const router = express.Router();
const profileDir = path.join(__dirname, '..', 'uploads', 'profiles');
fs.mkdirSync(profileDir, { recursive: true });
const profileUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, profileDir),
    filename: (req, file, cb) => cb(null, `${req.user.id}-${Date.now()}${path.extname(file.originalname).toLowerCase()}`)
  }),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, ['image/jpeg','image/png','image/webp'].includes(file.mimetype))
});

const REDIRECTS = {
  admin: '/admin/QueueLess_Admin_Panel/admin-dashboard.html',
  doctor: '/doctor-dashboard.html',
  patient: '/reception.html'
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.LOGIN_RATE_LIMIT || 20),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please wait 15 minutes and try again.' }
});

async function login(req, res, requiredRole) {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!email || !password) return res.status(400).json({ message: 'Email and password are required.' });

  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ message: 'Invalid email or password.' });
  }
  if (requiredRole && user.role !== requiredRole) {
    return res.status(403).json({ message: `This is not ${requiredRole === 'admin' ? 'an' : 'a'} ${requiredRole} account. Choose the correct login type.` });
  }

  const token = signToken(user);
  setAuthCookie(res, token);
  res.json({ message: 'Login successful.', token, user: user.toPublic(), redirect: REDIRECTS[user.role] });
}

// POST /api/auth/register  -> creates a patient account
router.post('/auth/register', loginLimiter, async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const phone = String(req.body.phone || '').trim();
  const password = String(req.body.password || '');

  if (!name || !email || !phone || !password) return res.status(400).json({ message: 'Please fill in all fields.' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });
  if (password.length < 6) return res.status(400).json({ message: 'Password must be at least 6 characters.' });
  if (await User.exists({ email })) return res.status(409).json({ message: 'An account with this email already exists.' });

  const user = await User.create({ name, email, phone, password: await bcrypt.hash(password, 10), role: 'patient' });
  res.status(201).json({ message: 'Patient account created successfully!', user: user.toPublic() });
});

// POST /api/auth/doctor/register — create a doctor account and publish it in the patient booking list.
router.post('/auth/doctor/register', loginLimiter, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const department = String(req.body.department || '').trim();
    const password = String(req.body.password || '');

    if (!name || !email || !phone || !department || !password) return res.status(400).json({ message: 'Please fill in all fields.' });
    if (!EMAIL_RE.test(email)) return res.status(400).json({ message: 'Please enter a valid email address.' });
    if (password.length < 8) return res.status(400).json({ message: 'Password must be at least 8 characters.' });
    if (!DEPARTMENTS.includes(department)) return res.status(400).json({ message: 'Please choose a valid department.' });
    if (await User.exists({ email })) return res.status(409).json({ message: 'An account with this email already exists.' });

    const user = await User.create({ name, email, phone, department, password: await bcrypt.hash(password, 10), role: 'doctor' });
    // Reuse an existing seeded/admin-listed doctor with the same name + department,
    // otherwise add the newly registered doctor to the booking catalogue.
    let doctor = await Doctor.findOne({ name, department });
    if (doctor && doctor.userId && String(doctor.userId) !== String(user._id)) {
      await User.findByIdAndDelete(user._id);
      return res.status(409).json({ message: 'A doctor with this name and department is already linked to another account. Contact the administrator.' });
    }
    if (!doctor) doctor = new Doctor({ name, department });
    doctor.email = email;
    doctor.userId = user._id;
    doctor.active = true;
    await doctor.save();
    // Attach pre-existing QueueLess bookings for this doctor to the new account.
    const Appointment = require('../src/models/Appointment');
    await Appointment.updateMany(
      { doctor: name, department, doctorUserId: null, $or: [{ doctorEmail: '' }, { doctorEmail: null }, { doctorEmail: { $exists: false } }] },
      { $set: { doctorUserId: user._id, doctorEmail: email } }
    );

    res.status(201).json({ message: 'Doctor account created successfully. Please sign in.', user: user.toPublic() });
  } catch (error) { next(error); }
});

// POST /api/auth/login  { email, password, role? }  (role = admin | doctor | patient)
router.post('/auth/login', loginLimiter, (req, res) => {
  const role = String(req.body.role || '').toLowerCase();
  return login(req, res, ['admin', 'doctor', 'patient'].includes(role) ? role : null);
});

// Used by admin/admin-login.html
router.post('/admin/login', loginLimiter, (req, res) => login(req, res, 'admin'));


// POST /api/auth/profile-photo — authenticated patient/doctor profile photo upload (Multer).
router.post('/auth/profile-photo', requireAuth(), (req, res, next) => {
  profileUpload.single('photo')(req, res, err => {
    if (err) return res.status(400).json({ message: err.message || 'Could not upload image.' });
    if (!req.file) return res.status(400).json({ message: 'Choose a JPG, PNG or WEBP image (max 3 MB).' });
    User.findByIdAndUpdate(req.user.id, { profileImage: `/uploads/profiles/${req.file.filename}` }, { new: true })
      .then(user => res.json({ message: 'Profile photo updated.', user: user.toPublic() }))
      .catch(next);
  });
});

router.get('/auth/me', requireAuth(), async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(401).json({ message: 'Account no longer exists.' });
  res.json({ user: user.toPublic() });
});
router.get('/admin/me', requireAuth('admin'), (req, res) => res.json({ admin: req.user }));

function logout(_req, res) {
  clearAuthCookie(res);
  res.json({ message: 'Logged out.' });
}
router.post('/auth/logout', logout);
router.post('/admin/logout', logout);

module.exports = router;
