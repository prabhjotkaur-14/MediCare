const express = require("express");
const router = express.Router();
const mongoose = require('mongoose');
const Doctor = require("../models/Doctor");
const User = require('../../models/User');
const Appointment = require('../models/Appointment');
const { requireAuth } = require('../../middleware/auth');

router.get("/", async (req, res, next) => {
  try {
    const filter = { active: true };
    if (req.query.department) filter.department = req.query.department;
    const doctors = await Doctor.find(filter).sort({ name: 1 }).lean();
    res.json({ doctors: doctors.map(d => ({ id: d._id, name: d.name, department: d.department })) });
  } catch (e) { next(e); }
});


router.get('/mine', requireAuth('doctor'), async (req, res, next) => {
  try {
    const doctor = await Doctor.findOne({ userId: req.user.id }).lean();
    if (!doctor) return res.status(404).json({ message: 'Doctor profile not linked. Please contact the administrator.' });
    res.json({ doctor });
  } catch (e) { next(e); }
});

// Admin's care-team page reads the same MongoDB records used by patient booking.
router.get('/manage', requireAuth('admin'), async (_req, res, next) => {
  try {
    const doctors = await Doctor.find().sort({ name: 1 }).lean();
    res.json({ doctors });
  } catch (e) { next(e); }
});

router.post('/manage', requireAuth('admin'), async (req, res, next) => {
  try {
    const { name, department, email = '', phone = '', shift = 'Morning', status = 'Available' } = req.body;
    if (!name || !department) return res.status(400).json({ message: 'Doctor name and department are required.' });
    const doctor = await Doctor.create({ name: String(name).trim(), department: String(department).trim(), email: String(email).trim().toLowerCase(), phone, shift, status, active: true });
    res.status(201).json({ doctor });
  } catch (e) { next(e); }
});

router.put('/manage/:id', requireAuth('admin'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Doctor not found.' });
    const doctor = await Doctor.findById(req.params.id);
    if (!doctor) return res.status(404).json({ message: 'Doctor not found.' });
    for (const key of ['name','department','email','phone','shift','status','active']) {
      if (req.body[key] !== undefined) doctor[key] = key === 'email' ? String(req.body[key]).trim().toLowerCase() : req.body[key];
    }
    await doctor.save();
    if (doctor.userId) {
      await User.findByIdAndUpdate(doctor.userId, { name: doctor.name, department: doctor.department, email: doctor.email, phone: doctor.phone });
      await Appointment.updateMany({ doctorUserId: doctor.userId }, { $set: { doctor: doctor.name, department: doctor.department, doctorEmail: doctor.email } });
    }
    res.json({ doctor });
  } catch (e) { next(e); }
});

router.delete('/manage/:id', requireAuth('admin'), async (req, res, next) => {
  try {
    const doctor = await Doctor.findByIdAndUpdate(req.params.id, { active: false }, { new: true });
    if (!doctor) return res.status(404).json({ message: 'Doctor not found.' });
    res.json({ doctor });
  } catch (e) { next(e); }
});
module.exports = router;
