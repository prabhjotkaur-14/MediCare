const express = require("express");
const router = express.Router();
const { requireAuth } = require("../../middleware/auth");

const QueueState = require("../models/QueueState");
const Appointment = require("../models/Appointment");
const { computeDerivedFields } = require("../utils/queueLogic");

/**
 * GET /api/queue/:department/:doctor/:date
 * Returns the shared current-token snapshot for a doctor's queue on a
 * given date. Every patient watching that doctor/date reads this same
 * document, so this is genuinely live/shared — not per-browser.
 */
router.get("/:department/:doctor/:date", async function (req, res, next) {
  try {
    const { department, doctor, date } = req.params;
    const queueState = await QueueState.findOne({ department, doctor, date }).lean();
    res.json({
      currentTokenNumber: queueState ? queueState.currentTokenNumber : 0
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/queue/:department/:doctor/:date/advance
 * Body: { steps?: number } (default 1). Moves the shared current token
 * forward. Used by both the "Refresh Queue" button (steps=1) and the
 * "Simulate No-Show Ahead" button (steps=2).
 *
 * NOTE: in a real deployment this would be restricted to the reception/
 * doctor dashboard (the system of record for who's actually been called
 * in), not callable by any patient. Left open here because that dashboard
 * is out of scope for Page 3/4 — documented as a known simplification.
 */
router.post("/:department/:doctor/:date/advance", requireAuth("admin", "doctor"), async function (req, res, next) {
  try {
    const { department, doctor, date } = req.params;
    const steps = Number.isInteger(req.body.steps) && req.body.steps > 0 ? req.body.steps : 1;

    const queueState = await QueueState.findOneAndUpdate(
      { department, doctor, date },
      { $inc: { currentTokenNumber: steps }, $set: { updatedAt: new Date() } },
      { upsert: true, new: true }
    );

    res.json({ currentTokenNumber: queueState.currentTokenNumber });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/queue/:department/:doctor/:date/for/:tokenNumber
 * Convenience endpoint: current token snapshot PLUS this specific
 * patient's derived fields (queuePosition/estimatedWait/status), so the
 * frontend doesn't have to duplicate computeDerivedFields in JS.
 */
router.get("/:department/:doctor/:date/for/:tokenNumber", async function (req, res, next) {
  try {
    const { department, doctor, date } = req.params;
    const tokenNumber = parseInt(req.params.tokenNumber, 10);
    if (!Number.isFinite(tokenNumber)) {
      return res.status(400).json({ error: "tokenNumber must be a number." });
    }

    const queueState = await QueueState.findOne({ department, doctor, date }).lean();
    const currentTokenNumber = queueState ? queueState.currentTokenNumber : 0;
    const derived = computeDerivedFields(tokenNumber, currentTokenNumber);

    res.json({ currentTokenNumber, ...derived });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
