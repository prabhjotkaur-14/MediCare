const express = require('express');
const mongoose = require('mongoose');
const { SECTION_KEYS, models, SectionMeta } = require('../models/Sections');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const DOCTOR_READABLE = ['patients', 'doctors', 'nurses', 'shifts', 'rooms'];

function clean(doc) {
  const { _id, position, createdAt, updatedAt, ...row } = doc;
  return row;
}

async function readSection(key) {
  const docs = await models[key].find({}).sort({ position: 1, _id: 1 }).lean();
  return docs.map(clean);
}

// GET /api/store -> { data: { doctors: [...], crew: [...], ... } }  (sections saved at least once)
router.get('/store', requireAuth('admin'), async (_req, res) => {
  const metas = await SectionMeta.find({}).lean();
  const saved = new Set(metas.map(m => m.key));
  const data = {};
  for (const key of SECTION_KEYS) {
    const rows = await readSection(key);
    if (saved.has(key) || rows.length) data[key] = rows;
  }
  res.json({ data });
});

router.get('/store/:key', requireAuth('admin', 'doctor'), async (req, res) => {
  const key = req.params.key;
  if (!SECTION_KEYS.includes(key)) return res.status(400).json({ message: 'Unknown section.' });
  if (req.user.role === 'doctor' && !DOCTOR_READABLE.includes(key)) return res.status(403).json({ message: 'Not allowed.' });
  res.json({ key, value: await readSection(key) });
});

// PUT /api/store/:key  { value: [ {row}, {row}, ... ] }  -> the collection now holds exactly these rows
router.put('/store/:key', requireAuth('admin'), async (req, res) => {
  const key = req.params.key;
  if (!SECTION_KEYS.includes(key)) return res.status(400).json({ message: 'Unknown section.' });
  const rows = req.body.value;
  if (!Array.isArray(rows)) return res.status(400).json({ message: 'value must be an array.' });
  if (rows.length > 5000) return res.status(400).json({ message: 'Too many rows.' });

  const docs = rows
    .filter(r => r && typeof r === 'object' && !Array.isArray(r))
    .map((r, i) => {
      const row = {};
      for (const [k, v] of Object.entries(r)) {
        if (!k.startsWith('$') && !k.includes('.') && !['_id', 'position', 'createdAt', 'updatedAt'].includes(k)) row[k] = v;
      }
      return { ...row, position: i };
    });

  const Model = models[key];
  await Model.deleteMany({});
  if (docs.length) await Model.insertMany(docs, { ordered: true });
  await SectionMeta.updateOne({ key }, { $set: { count: docs.length } }, { upsert: true });
  res.json({ message: 'Saved.', key, count: docs.length });
});

// One-time move of data saved by the previous version (single "stores" collection).
async function migrateOldStore() {
  const db = mongoose.connection.db;
  const exists = await db.listCollections({ name: 'stores' }).hasNext();
  if (!exists) return;
  const old = await db.collection('stores').find({}).toArray();
  for (const doc of old) {
    if (!SECTION_KEYS.includes(doc.key) || !Array.isArray(doc.value)) continue;
    if (await models[doc.key].estimatedDocumentCount()) continue;
    const rows = doc.value.filter(r => r && typeof r === 'object').map((r, i) => ({ ...r, position: i }));
    if (rows.length) await models[doc.key].insertMany(rows);
    await SectionMeta.updateOne({ key: doc.key }, { $set: { count: rows.length } }, { upsert: true });
  }
  await db.collection('stores').drop();
  console.log('Moved old section data into separate collections.');
}

module.exports = router;
module.exports.migrateOldStore = migrateOldStore;
