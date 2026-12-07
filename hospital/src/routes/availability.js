const express = require("express");
const router = express.Router();

const Appointment = require("../models/Appointment");
const { TIME_SLOTS, isSlotInPast } = require("../utils/queueLogic");

/**
 * GET /api/availability?department=&doctor=&date=
 * Returns which of the standard time slots are already booked for that
 * doctor/date, plus which have already passed if the date is today — this
 * is what Page 3 uses to grey out options in the time-slot dropdown,
 * replacing the old LocalStorage "queueless_booked_slots" simulation with
 * a real, shared, database-backed answer.
 */
router.get("/", async function (req, res, next) {
  try {
    const { department, doctor, date } = req.query;
    if (!department || !doctor || !date) {
      return res.status(400).json({ error: "department, doctor and date are all required." });
    }

    const booked = await Appointment.find({
      department, doctor, date, cancelled: false, priority: "Normal"
    }).select("time -_id").lean();

    const bookedTimes = new Set(booked.map((b) => b.time));
    const todayStr = new Date().toISOString().split("T")[0];
    const now = new Date();

    const slots = TIME_SLOTS.map((time) => ({
      time,
      booked: bookedTimes.has(time),
      past: isSlotInPast(date, time, now, todayStr)
    }));

    res.json({ slots });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
