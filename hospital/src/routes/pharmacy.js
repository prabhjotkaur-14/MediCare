const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const { requireAuth } = require('../../middleware/auth');
const Medicine = require('../models/Medicine');
const PharmacyOrder = require('../models/PharmacyOrder');

router.get('/medicines', async (_req, res, next) => {
  try { res.json({ medicines: await Medicine.find({ active: true, stock: { $gt: 0 } }).sort({ category: 1, name: 1 }).lean() }); }
  catch (e) { next(e); }
});
router.post('/orders', requireAuth('patient'), async (req, res, next) => {
  try {
    const items = Array.isArray(req.body.items) ? req.body.items : [];
    if (!items.length || items.length > 30) return res.status(400).json({ message: 'Add at least one medicine.' });
    let total = 0; const lines = [];
    for (const item of items) {
      if (!mongoose.isValidObjectId(item.medicineId)) return res.status(400).json({ message: 'Invalid medicine.' });
      const qty = Math.max(1, Math.min(20, Number(item.quantity) || 1));
      const med = await Medicine.findOne({ _id: item.medicineId, active: true, stock: { $gte: qty } });
      if (!med) return res.status(409).json({ message: 'Medicine unavailable or insufficient stock.' });
      med.stock -= qty; await med.save();
      lines.push({ medicineId: med._id, name: med.name, quantity: qty, unitPrice: med.price });
      total += med.price * qty;
    }
    const order = await PharmacyOrder.create({ patientUserId: req.user.id, patientName: req.user.name, items: lines, total });
    res.status(201).json({ message: 'Pharmacy order placed.', order });
  } catch (e) { next(e); }
});
router.get('/orders/mine', requireAuth('patient'), async (req, res, next) => {
  try { res.json({ orders: await PharmacyOrder.find({ patientUserId: req.user.id }).sort({ createdAt: -1 }).lean() }); }
  catch (e) { next(e); }
});
module.exports = router;
