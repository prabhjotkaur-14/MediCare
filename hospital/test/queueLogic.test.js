/**
 * Plain-Node unit tests for src/utils/queueLogic.js — no DB, no Express,
 * no test framework dependency. Run with: node test/queueLogic.test.js
 */

const assert = require("assert");
const {
  formatToken,
  counterKeyFor,
  queueKeyFor,
  initialCurrentTokenNumber,
  computeDerivedFields,
  parseSlotToMinutes,
  isSlotInPast,
  validateAppointmentInput
} = require("../src/utils/queueLogic");

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("  ✓", name);
  } catch (e) {
    console.error("  ✗", name);
    console.error("   ", e.message);
    process.exitCode = 1;
  }
}

console.log("formatToken");
test("pads normal token to 3 digits", () => {
  assert.strictEqual(formatToken("Normal", 21), "A-021");
});
test("pads emergency token with E prefix", () => {
  assert.strictEqual(formatToken("Emergency", 1), "E-001");
});
test("handles numbers >= 1000 without truncating", () => {
  assert.strictEqual(formatToken("Normal", 1042), "A-1042");
});

console.log("counterKeyFor / queueKeyFor");
test("counter key separates normal/emergency by date", () => {
  assert.strictEqual(counterKeyFor("Normal", "2026-10-22"), "normal_2026-10-22");
  assert.strictEqual(counterKeyFor("Emergency", "2026-10-22"), "emergency_2026-10-22");
});
test("queue key is unique per department+doctor+date", () => {
  const a = queueKeyFor("Cardiology", "Dr. Sharma", "2026-10-22");
  const b = queueKeyFor("Cardiology", "Dr. Kapoor", "2026-10-22");
  assert.notStrictEqual(a, b);
});

console.log("initialCurrentTokenNumber");
test("normal priority starts 2-4 tokens behind", () => {
  const rng = () => 0; // forces minimum gap (2)
  assert.strictEqual(initialCurrentTokenNumber(21, "Normal", rng), 19);
});
test("normal priority never goes below 1", () => {
  const rng = () => 0.99; // forces max gap (4)
  assert.strictEqual(initialCurrentTokenNumber(2, "Normal", rng), 1);
});
test("emergency priority starts 0-1 tokens behind", () => {
  const rng = () => 0.99; // forces max gap (1)
  assert.strictEqual(initialCurrentTokenNumber(5, "Emergency", rng), 4);
});

console.log("computeDerivedFields");
test("matches the spec's worked example: A-021 vs current A-018", () => {
  const result = computeDerivedFields(21, 18);
  assert.strictEqual(result.queuePosition, 2);
  assert.strictEqual(result.estimatedWait, 10);
  assert.strictEqual(result.status, "Waiting");
});
test("one token away is status Next", () => {
  const result = computeDerivedFields(21, 20);
  assert.strictEqual(result.queuePosition, 0);
  assert.strictEqual(result.status, "Next");
});
test("current token equals patient token is Your Turn", () => {
  const result = computeDerivedFields(21, 21);
  assert.strictEqual(result.status, "Your Turn");
  assert.strictEqual(result.queuePosition, 0);
  assert.strictEqual(result.estimatedWait, 0);
});
test("current token somehow ahead of patient token still reads as Your Turn (no negative wait)", () => {
  const result = computeDerivedFields(21, 23);
  assert.strictEqual(result.status, "Your Turn");
  assert.strictEqual(result.queuePosition, 0);
});

console.log("parseSlotToMinutes / isSlotInPast");
test("parses AM correctly", () => {
  assert.strictEqual(parseSlotToMinutes("09:30 AM"), 9 * 60 + 30);
});
test("parses PM correctly (adds 12h, except 12 PM)", () => {
  assert.strictEqual(parseSlotToMinutes("02:30 PM"), 14 * 60 + 30);
  assert.strictEqual(parseSlotToMinutes("12:00 PM"), 12 * 60);
});
test("12 AM is midnight (0 minutes)", () => {
  assert.strictEqual(parseSlotToMinutes("12:00 AM"), 0);
});
test("returns null for garbage input", () => {
  assert.strictEqual(parseSlotToMinutes("whenever"), null);
});
test("a future date is never 'in the past' regardless of time", () => {
  const now = new Date("2026-10-22T23:00:00");
  assert.strictEqual(isSlotInPast("2026-10-23", "09:00 AM", now, "2026-10-22"), false);
});
test("today + a slot earlier than now is in the past", () => {
  const now = new Date("2026-10-22T15:00:00");
  assert.strictEqual(isSlotInPast("2026-10-22", "09:00 AM", now, "2026-10-22"), true);
});
test("today + a slot later than now is NOT in the past", () => {
  const now = new Date("2026-10-22T08:00:00");
  assert.strictEqual(isSlotInPast("2026-10-22", "09:00 AM", now, "2026-10-22"), false);
});

console.log("validateAppointmentInput");
const doctorsByDepartment = {
  "Cardiology": ["Dr. Sharma", "Dr. Kapoor"],
  "General Medicine": ["Dr. Iyer", "Dr. Bansal"]
};

test("valid normal booking passes", () => {
  const { valid, errors } = validateAppointmentInput({
    patientName: "Aarav Mehta",
    department: "Cardiology",
    doctor: "Dr. Sharma",
    date: "2026-10-25",
    time: "09:00 AM",
    priority: "Normal"
  }, doctorsByDepartment);
  assert.strictEqual(valid, true);
  assert.deepStrictEqual(errors, {});
});

test("emergency booking does not require a time slot", () => {
  const { valid, errors } = validateAppointmentInput({
    patientName: "Priya Nair",
    department: "Cardiology",
    doctor: "Dr. Kapoor",
    date: "2026-10-25",
    priority: "Emergency"
  }, doctorsByDepartment);
  assert.strictEqual(valid, true);
  assert.strictEqual(errors.time, undefined);
});

test("missing patient name is rejected", () => {
  const { valid, errors } = validateAppointmentInput({
    department: "Cardiology", doctor: "Dr. Sharma", date: "2026-10-25", time: "09:00 AM"
  }, doctorsByDepartment);
  assert.strictEqual(valid, false);
  assert.ok(errors.patientName);
});

test("doctor not in the selected department is rejected", () => {
  const { valid, errors } = validateAppointmentInput({
    patientName: "X", department: "Cardiology", doctor: "Dr. Iyer", date: "2026-10-25", time: "09:00 AM"
  }, doctorsByDepartment);
  assert.strictEqual(valid, false);
  assert.ok(errors.doctor);
});

test("malformed date is rejected", () => {
  const { valid, errors } = validateAppointmentInput({
    patientName: "X", department: "Cardiology", doctor: "Dr. Sharma", date: "25-10-2026", time: "09:00 AM"
  }, doctorsByDepartment);
  assert.strictEqual(valid, false);
  assert.ok(errors.date);
});

console.log("\n" + passed + " passing");
if (process.exitCode === 1) {
  console.error("SOME TESTS FAILED");
} else {
  console.log("ALL TESTS PASSED");
}
