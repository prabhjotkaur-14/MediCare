/**
 * queueLogic.js
 *
 * Pure, dependency-free business logic for QueueLess appointment booking
 * and live-queue simulation. Deliberately has NO database or Express code
 * in it, so it can be unit-tested in isolation (see /test/queueLogic.test.js)
 * and reused identically by any route that needs it.
 */

const DEPARTMENTS = [
  "Cardiology",
  "General Medicine",
  "Orthopedics",
  "Dermatology",
  "Pediatrics"
];

const TIME_SLOTS = [
  "09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM",
  "11:00 AM", "11:30 AM", "02:00 PM", "02:30 PM",
  "03:00 PM", "03:30 PM"
];

/** Formats a token like "A-021" or "E-001". */
function formatToken(priority, number) {
  const prefix = priority === "Emergency" ? "E" : "A";
  const padded = String(number).padStart(3, "0");
  return prefix + "-" + padded;
}

/** The Counter document key for a given priority + calendar date (YYYY-MM-DD). */
function counterKeyFor(priority, dateStr) {
  const kind = priority === "Emergency" ? "emergency" : "normal";
  return kind + "_" + dateStr;
}

/** The QueueState document key for a given department + doctor + date. */
function queueKeyFor(department, doctor, dateStr) {
  return department + "|" + doctor + "|" + dateStr;
}

/**
 * When a doctor's queue has no patients booked yet today, this picks a
 * starting "current token" a few steps behind the first patient's token,
 * so the queue doesn't feel like it starts exactly at the first booking
 * (mirrors a doctor already having a short real-world queue running).
 * `rng` is injectable so tests can make this deterministic.
 */
function initialCurrentTokenNumber(tokenNumber, priority, rng = Math.random) {
  const gap = priority === "Emergency"
    ? Math.floor(rng() * 2)       // 0-1 people ahead
    : Math.floor(rng() * 3) + 2;  // 2-4 people ahead
  return Math.max(tokenNumber - gap, 1);
}

/**
 * Given a patient's own token number and the queue's shared current
 * token number, derive what the patient should see.
 */
function computeDerivedFields(tokenNumber, currentTokenNumber) {
  const remaining = tokenNumber - currentTokenNumber;
  const queuePosition = Math.max(remaining - 1, 0);
  const estimatedWait = queuePosition * 5;

  let status;
  if (remaining <= 0) status = "Your Turn";
  else if (remaining === 1) status = "Next";
  else status = "Waiting";

  return { queuePosition, estimatedWait, status };
}

/** Parses "hh:mm AM/PM" into minutes-since-midnight, or null if unparseable. */
function parseSlotToMinutes(label) {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(label).trim());
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3].toUpperCase();

  if (meridiem === "PM" && hours !== 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;

  return hours * 60 + minutes;
}

/** True if `timeLabel` on `dateStr` has already passed, relative to `now`. */
function isSlotInPast(dateStr, timeLabel, now, todayStr) {
  if (dateStr !== todayStr) return false;
  const slotMinutes = parseSlotToMinutes(timeLabel);
  if (slotMinutes === null) return false;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return slotMinutes <= nowMinutes;
}

/**
 * Validates a booking request body. Returns { valid, errors } where
 * errors is a map of fieldName -> message, so the API and the frontend
 * can show field-level errors consistently.
 */
function validateAppointmentInput(body, doctorsByDepartment) {
  const errors = {};
  const patientName = (body.patientName || "").trim();
  const department = body.department;
  const doctor = body.doctor;
  const date = body.date;
  const time = body.time;
  const priority = body.priority === "Emergency" ? "Emergency" : "Normal";

  if (!patientName) errors.patientName = "Patient name is required.";
  if (!department || !DEPARTMENTS.includes(department)) errors.department = "A valid department is required.";

  const validDoctors = (doctorsByDepartment && doctorsByDepartment[department]) || [];
  if (!doctor || (validDoctors.length > 0 && !validDoctors.includes(doctor))) {
    errors.doctor = "A valid doctor for this department is required.";
  }

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    errors.date = "A valid appointment date (YYYY-MM-DD) is required.";
  }

  if (priority !== "Emergency") {
    if (!time || !TIME_SLOTS.includes(time)) {
      errors.time = "A valid time slot is required.";
    }
  }

  return { valid: Object.keys(errors).length === 0, errors, normalized: { patientName, department, doctor, date, time, priority } };
}

module.exports = {
  DEPARTMENTS,
  TIME_SLOTS,
  formatToken,
  counterKeyFor,
  queueKeyFor,
  initialCurrentTokenNumber,
  computeDerivedFields,
  parseSlotToMinutes,
  isSlotInPast,
  validateAppointmentInput
};
