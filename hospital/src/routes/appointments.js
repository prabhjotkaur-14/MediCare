const express = require("express");
const router = express.Router();
const { decode } = require("../../middleware/auth");
router.use((req, _res, next) => { req.user = decode(req); next(); });

const Appointment = require("../models/Appointment");
const QueueState = require("../models/QueueState");
const Counter = require("../models/Counter");
const Doctor = require("../models/Doctor");
const { uploadAppointmentDocument } = require("../middleware/upload");
const {
  formatToken,
  counterKeyFor,
  initialCurrentTokenNumber,
  computeDerivedFields,
  isSlotInPast,
  validateAppointmentInput
} = require("../utils/queueLogic");

/** Builds { department: [doctorName, ...] } from the Doctor collection. */
async function loadDoctorsByDepartment() {
  const doctors = await Doctor.find({ active: true }).lean();
  const byDept = {};
  for (const d of doctors) {
    if (!byDept[d.department]) byDept[d.department] = [];
    byDept[d.department].push(d.name);
  }
  return byDept;
}

/**
 * Atomically gets the next token number for a priority+date, via MongoDB's
 * $inc (guaranteed atomic — this is what makes concurrent bookings safe).
 * A fixed base is added to every sequence value so normal tokens start at
 * A-018 and emergency tokens start at E-001, matching the original spec's
 * worked examples.
 */
async function nextTokenNumber(priority, dateStr) {
  const key = counterKeyFor(priority, dateStr);
  const base = priority === "Emergency" ? 0 : 17;
  const counter = await Counter.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { upsert: true, new: true }
  );
  return counter.seq + base;
}

/**
 * POST /api/appointments
 * Books a new appointment. Optional multipart "document" field (Multer)
 * for a supporting file; everything else is JSON fields in the same
 * multipart form, or a plain JSON body if no file is attached.
 */
router.post("/", function (req, res, next) {
  if (!req.user || req.user.role !== "patient") return res.status(401).json({ error: "Please log in with a patient account first." });
  uploadAppointmentDocument(req, res, function (err) {
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    handleBooking(req, res).catch(next);
  });
});

async function handleBooking(req, res) {
  const doctorsByDepartment = await loadDoctorsByDepartment();
  const { valid, errors, normalized } = validateAppointmentInput(req.body, doctorsByDepartment);

  if (!valid) {
    return res.status(422).json({ error: "Validation failed", fields: errors });
  }

  const { department, doctor, date, time, priority } = normalized;
  const doctorRecord = await Doctor.findOne({ name: doctor, department, active: true }).lean();
  const patientName = req.user.name;
  const todayStr = new Date().toISOString().split("T")[0];

  if (priority !== "Emergency") {
    if (isSlotInPast(date, time, new Date(), todayStr)) {
      return res.status(422).json({ error: "Validation failed", fields: { time: "That time slot has already passed today." } });
    }

    // Race-condition-safe conflict check: a second simultaneous booking for
    // the same department+doctor+date+time will fail at the database's
    // unique index (see Appointment model) even if this check somehow
    // raced past it — this is a real guarantee, not a simulated one.
    const existing = await Appointment.findOne({ department, doctor, date, time, cancelled: false, priority: "Normal" });
    if (existing) {
      return res.status(409).json({ error: "That slot was just booked by another patient. Please choose another.", fields: { time: "Already booked." } });
    }
  }

  const tokenNumber = await nextTokenNumber(priority, date);
  const token = formatToken(priority, tokenNumber);
  const effectiveTime = priority === "Emergency" ? "Immediate" : time;

  let appointment;
  try {
    appointment = await Appointment.create({
      patientName, patientUserId: req.user ? req.user.id : null, department, doctor,
      doctorUserId: doctorRecord?.userId || null, doctorEmail: doctorRecord?.email || '',
      date, time: effectiveTime, priority,
      token, tokenNumber,
      attachment: req.file ? {
        originalName: req.file.originalname,
        storedName: req.file.filename,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size
      } : undefined
    });
  } catch (err) {
    // Unique index violation = a genuine race lost at the database level.
    if (err.code === 11000) {
      return res.status(409).json({ error: "That slot was just booked by another patient. Please choose another.", fields: { time: "Already booked." } });
    }
    throw err;
  }

  // Ensure a shared QueueState exists for this department+doctor+date.
  // Only set an initial currentTokenNumber if this is the very first
  // appointment for that doctor today — otherwise, leave the existing
  // shared state untouched so this patient simply joins the real queue.
  let queueState = await QueueState.findOne({ department, doctor, date });
  if (!queueState) {
    queueState = await QueueState.create({
      department, doctor, date,
      currentTokenNumber: initialCurrentTokenNumber(tokenNumber, priority)
    });
  }

  const derived = computeDerivedFields(tokenNumber, queueState.currentTokenNumber);

  res.status(201).json({
    appointment: {
      id: appointment._id,
      patientName: appointment.patientName,
      department: appointment.department,
      doctor: appointment.doctor,
      date: appointment.date,
      time: appointment.time,
      priority: appointment.priority,
      token: appointment.token,
      tokenNumber: appointment.tokenNumber,
      attachment: appointment.attachment || null,
      createdAt: appointment.createdAt
    },
    queue: {
      currentTokenNumber: queueState.currentTokenNumber,
      ...derived
    }
  });
}

/** Patient appointments and doctor-specific patient flow, both sourced from MongoDB. */
router.get("/mine", async function (req, res, next) {
  try {
    if (!req.user || req.user.role !== 'patient') return res.status(403).json({ error: 'Patient login required.' });
    const appointments = await Appointment.find({ patientUserId: req.user.id, cancelled: false }).sort({ date: -1, time: 1 }).lean();
    res.json({ appointments: appointments.map(a => ({ id: a._id, patientName: a.patientName, department: a.department, doctor: a.doctor, date: a.date, time: a.time, priority: a.priority, token: a.token, tokenNumber: a.tokenNumber })) });
  } catch (e) { next(e); }
});
router.get("/doctor", async function (req, res, next) {
  try {
    if (!req.user || req.user.role !== 'doctor') return res.status(403).json({ error: 'Doctor login required.' });
    const appointments = await Appointment.find({
      $or: [{ doctorUserId: req.user.id }, { doctorEmail: String(req.user.email || '').toLowerCase() }],
      cancelled: false
    }).sort({ date: 1, time: 1 }).lean();
    const User = require('../../models/User');
    const patientIds = [...new Set(appointments.map(a => String(a.patientUserId || '')).filter(Boolean))];
    const patients = await User.find({ _id: { $in: patientIds } }).select('name email phone').lean();
    const patientMap = new Map(patients.map(p => [String(p._id), p]));
    res.json({ appointments: appointments.map(a => {
      const p = patientMap.get(String(a.patientUserId || '')) || {};
      return { id: a._id, patientName: a.patientName, patientEmail: p.email || '', patientPhone: p.phone || '', department: a.department, doctor: a.doctor, date: a.date, time: a.time, priority: a.priority, token: a.token, status: 'Booked' };
    }) });
  } catch (e) { next(e); }
});

/** GET /api/appointments/:id — fetch one appointment plus its live queue snapshot. */
router.get("/:id", async function (req, res, next) {
  try {
    const appointment = await Appointment.findById(req.params.id).lean();
    if (!appointment || appointment.cancelled) {
      return res.status(404).json({ error: "Appointment not found." });
    }

    const queueState = await QueueState.findOne({
      department: appointment.department,
      doctor: appointment.doctor,
      date: appointment.date
    }).lean();

    const currentTokenNumber = queueState ? queueState.currentTokenNumber : 0;
    const derived = computeDerivedFields(appointment.tokenNumber, currentTokenNumber);

    res.json({
      appointment: {
        id: appointment._id,
        patientName: appointment.patientName,
        department: appointment.department,
        doctor: appointment.doctor,
        date: appointment.date,
        time: appointment.time,
        priority: appointment.priority,
        token: appointment.token,
        tokenNumber: appointment.tokenNumber,
        attachment: appointment.attachment || null,
        createdAt: appointment.createdAt
      },
      queue: { currentTokenNumber, ...derived }
    });
  } catch (err) {
    if (err.name === "CastError") return res.status(404).json({ error: "Appointment not found." });
    next(err);
  }
});

/** GET /api/appointments?ids=a,b,c — fetch several by id (used by "My Appointments"). */
router.get("/", async function (req, res, next) {
  try {
    const idsParam = req.query.ids;
    if (!idsParam) {
      return res.status(400).json({ error: "Pass ?ids=id1,id2,... to list appointments." });
    }
    const ids = idsParam.split(",").map((s) => s.trim()).filter(Boolean);
    const appointments = await Appointment.find({ _id: { $in: ids }, cancelled: false })
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      appointments: appointments.map((a) => ({
        id: a._id,
        patientName: a.patientName,
        department: a.department,
        doctor: a.doctor,
        date: a.date,
        time: a.time,
        priority: a.priority,
        token: a.token,
        tokenNumber: a.tokenNumber,
        createdAt: a.createdAt
      }))
    });
  } catch (err) {
    next(err);
  }
});

/** DELETE /api/appointments/:id — cancels (soft-deletes) an appointment, freeing its slot. */
router.delete("/:id", async function (req, res, next) {
  try {
    const appointment = await Appointment.findByIdAndUpdate(
      req.params.id,
      { cancelled: true },
      { new: true }
    );
    if (!appointment) {
      return res.status(404).json({ error: "Appointment not found." });
    }
    res.json({ cancelled: true, id: appointment._id });
  } catch (err) {
    if (err.name === "CastError") return res.status(404).json({ error: "Appointment not found." });
    next(err);
  }
});

module.exports = router;
