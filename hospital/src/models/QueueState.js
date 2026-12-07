const mongoose = require("mongoose");

/**
 * One shared "current token being served" pointer per department+doctor+date.
 * This is the key structural fix over the old LocalStorage prototype: there,
 * each browser tracked its own fake "current token" independently, so two
 * patients booked with the same doctor would each see a different, made-up
 * queue. Here, every patient watching the same doctor's queue reads and
 * advances the same document, so "Refresh Queue" / "Simulate No-Show" moves
 * the queue for everyone, not just the browser that clicked the button.
 */
const queueStateSchema = new mongoose.Schema({
  department: { type: String, required: true },
  doctor: { type: String, required: true },
  date: { type: String, required: true }, // "YYYY-MM-DD"
  currentTokenNumber: { type: Number, required: true, default: 0 },
  updatedAt: { type: Date, default: Date.now }
});

queueStateSchema.index({ department: 1, doctor: 1, date: 1 }, { unique: true });

module.exports = mongoose.model("QueueState", queueStateSchema);
