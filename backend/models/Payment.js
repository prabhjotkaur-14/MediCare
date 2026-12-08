const mongoose = require("mongoose");

// One document per UPI payment attempt. An order can have several attempts
// (e.g. first one failed, second one succeeded) - all of them are kept as history.
const paymentSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, index: true },
    customerPhone: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },

    method: { type: String, default: "UPI" },
    upiId: { type: String, required: true },
    payeeName: { type: String, required: true },

    // Unique reference embedded in the UPI link (tr=) so the payment can be
    // found in the bank statement / Google Pay history.
    transactionRef: { type: String, required: true, unique: true },

    // Bank reference number (UTR) typed in by the customer after paying
    utr: { type: String, default: null },

    // Initiated -> Success | Failed
    status: { type: String, enum: ["Initiated", "Success", "Failed"], default: "Initiated" },

    // Customer-reported payments are checked by the pharmacist against the bank account
    verification: { type: String, enum: ["Unverified", "Verified", "Rejected"], default: "Unverified" },

    failureReason: { type: String, default: null },

    history: [
      {
        status: String,
        note: String,
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

// A UTR can only ever be used for one payment
paymentSchema.index({ utr: 1 }, { unique: true, partialFilterExpression: { utr: { $type: "string" } } });

module.exports = mongoose.model("Payment", paymentSchema);
