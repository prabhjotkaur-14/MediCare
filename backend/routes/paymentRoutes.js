const express = require("express");
const mongoose = require("mongoose");
const crypto = require("crypto");

const router = express.Router();

const Order = require("../models/Order");
const Payment = require("../models/Payment");
const pharmacistAuth = require("../middleware/authMiddleware");
const upi = require("../config/upi");

function buildUpiLink(payment) {
  const params = new URLSearchParams({
    pa: payment.upiId,
    pn: payment.payeeName,
    am: payment.amount.toFixed(2),
    cu: upi.currency,
    tr: payment.transactionRef,
    tn: `MediQueue order ${String(payment.order).slice(-6)}`,
  });
  return `upi://pay?${params.toString()}`;
}

function publicPayment(payment) {
  return {
    _id: payment._id,
    order: payment.order,
    amount: payment.amount,
    status: payment.status,
    verification: payment.verification,
    transactionRef: payment.transactionRef,
    upiId: payment.upiId,
    payeeName: payment.payeeName,
  };
}

// Finds a payment and checks it belongs to the phone number that placed the order
async function findOwnPayment(id, phone) {
  if (!mongoose.Types.ObjectId.isValid(id)) return null;
  const payment = await Payment.findById(id);
  if (!payment || payment.customerPhone !== String(phone || "").trim()) return null;
  return payment;
}

// START A UPI PAYMENT FOR AN ORDER
router.post("/initiate", async (req, res) => {
  try {
    const { orderId, customerPhone } = req.body;
    const phone = String(customerPhone || "").trim();

    if (!mongoose.Types.ObjectId.isValid(orderId) || !phone) {
      return res.status(400).json({ success: false, message: "Invalid order details." });
    }

    const order = await Order.findOne({ _id: orderId, customerPhone: phone });

    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found." });
    }

    if (order.status === "Cancelled") {
      return res.status(400).json({ success: false, message: "This order was cancelled." });
    }

    if (order.paymentStatus === "Paid") {
      return res.status(400).json({ success: false, message: "This order is already paid." });
    }

    // Already submitted a payment that is waiting for pharmacist verification
    const pending = await Payment.findOne({ order: order._id, status: "Success", verification: "Unverified" });
    if (pending) {
      return res.status(400).json({
        success: false,
        message: "A payment for this order is already awaiting verification.",
      });
    }

    // The amount always comes from the saved order - never from the browser
    const paymentId = new mongoose.Types.ObjectId();

    const payment = await Payment.create({
      _id: paymentId,
      order: order._id,
      customerPhone: phone,
      amount: order.totalAmount,
      upiId: upi.upiId,
      payeeName: upi.payeeName,
      transactionRef: `MQ${paymentId.toString()}${crypto.randomBytes(2).toString("hex")}`.slice(0, 35),
      history: [{ status: "Initiated", note: "UPI payment started" }],
    });

    return res.status(201).json({
      success: true,
      payment: publicPayment(payment),
      upiLink: buildUpiLink(payment),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to start payment." });
  }
});

// CUSTOMER SAYS "I PAID" (with the 12-digit UTR from Google Pay / their UPI app)
router.post("/:id/confirm", async (req, res) => {
  try {
    const utr = String(req.body.utr || "").trim();

    if (!/^\d{12}$/.test(utr)) {
      return res.status(400).json({
        success: false,
        message: "Enter the 12-digit UPI transaction / UTR number.",
      });
    }

    const payment = await findOwnPayment(req.params.id, req.body.customerPhone);

    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment not found." });
    }

    if (payment.status !== "Initiated") {
      return res.status(400).json({ success: false, message: `Payment already marked as ${payment.status}.` });
    }

    const used = await Payment.findOne({ utr });
    if (used) {
      return res.status(409).json({ success: false, message: "This transaction number was already used." });
    }

    payment.status = "Success";
    payment.utr = utr;
    payment.history.push({ status: "Success", note: `Customer submitted UTR ${utr}` });
    await payment.save();

    await Order.updateOne(
      { _id: payment.order },
      { $set: { paymentMethod: "Online", paymentStatus: "Pending" } }
    );

    return res.json({
      success: true,
      message: "Payment recorded. The pharmacist will verify it shortly.",
      payment: publicPayment(payment),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "This transaction number was already used." });
    }
    return res.status(500).json({ success: false, message: "Unable to record payment." });
  }
});

// PAYMENT FAILED / CANCELLED BY CUSTOMER
router.post("/:id/fail", async (req, res) => {
  try {
    const payment = await findOwnPayment(req.params.id, req.body.customerPhone);

    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment not found." });
    }

    if (payment.status !== "Initiated") {
      return res.status(400).json({ success: false, message: `Payment already marked as ${payment.status}.` });
    }

    const reason = String(req.body.reason || "Payment failed or cancelled").trim().slice(0, 200);

    payment.status = "Failed";
    payment.failureReason = reason;
    payment.history.push({ status: "Failed", note: reason });
    await payment.save();

    await Order.updateOne(
      { _id: payment.order, paymentStatus: { $ne: "Paid" } },
      { $set: { paymentMethod: "Online", paymentStatus: "Failed" } }
    );

    return res.json({ success: true, message: "Payment failure recorded.", payment: publicPayment(payment) });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to record failure." });
  }
});

// ALL PAYMENTS - PHARMACIST ONLY
router.get("/", pharmacistAuth, async (req, res) => {
  try {
    const payments = await Payment.find().sort({ createdAt: -1 }).limit(500);
    return res.json({ success: true, payments });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to fetch payments." });
  }
});

// VERIFY / REJECT A CUSTOMER-REPORTED PAYMENT - PHARMACIST ONLY
// body: { action: "verify" | "reject" }
router.patch("/:id/verify", pharmacistAuth, async (req, res) => {
  try {
    const { action } = req.body;

    if (!["verify", "reject"].includes(action) || !mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid request." });
    }

    const payment = await Payment.findById(req.params.id);

    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment not found." });
    }

    if (payment.status !== "Success" || payment.verification !== "Unverified") {
      return res.status(400).json({ success: false, message: "This payment is not waiting for verification." });
    }

    if (action === "verify") {
      payment.verification = "Verified";
      payment.history.push({ status: "Verified", note: "Pharmacist confirmed money received" });
      await Order.updateOne({ _id: payment.order }, { $set: { paymentMethod: "Online", paymentStatus: "Paid" } });
    } else {
      payment.verification = "Rejected";
      payment.status = "Failed";
      payment.failureReason = "Pharmacist could not find this payment in the bank account";
      payment.history.push({ status: "Rejected", note: payment.failureReason });
      await Order.updateOne({ _id: payment.order, paymentStatus: { $ne: "Paid" } }, { $set: { paymentStatus: "Failed" } });
    }

    await payment.save();
    return res.json({ success: true, payment });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to update payment." });
  }
});

module.exports = router;
