const mongoose = require("mongoose");

/**
 * A tiny atomic-increment counter, one document per (priority + date).
 * Token numbers are generated with findOneAndUpdate({ $inc: { seq: 1 } },
 * { upsert: true }), which MongoDB guarantees is atomic — this is the real
 * fix for the "race condition" the old LocalStorage version could only
 * simulate (two tabs booking at once could never actually collide here,
 * because MongoDB serializes the increment).
 */
const counterSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true }, // e.g. "normal_2026-10-22"
  seq: { type: Number, default: 0 }
});

module.exports = mongoose.model("Counter", counterSchema);
