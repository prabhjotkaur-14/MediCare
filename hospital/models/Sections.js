const mongoose = require('mongoose');

// The 8 admin panel sections save into these MongoDB collections (one document per table row).
//   Care Team     -> doctors, nurses
//   Hospital Crew -> crew
//   Duty Roster   -> shifts
//   Patient Flow  -> patients
//   Patient Voice -> complaints
//   Finance Desk  -> bills
//   Stay & Care   -> rooms
//   Supply Hub    -> supplies
const SECTION_KEYS = ['doctors', 'nurses', 'crew', 'shifts', 'patients', 'complaints', 'bills', 'rooms', 'supplies'];

const models = {};
for (const key of SECTION_KEYS) {
  // strict:false -> every field from the page form is saved as-is (name, phone, status, ...)
  const schema = new mongoose.Schema({ position: { type: Number, index: true } }, { strict: false, id: false, timestamps: true, versionKey: false });
  models[key] = mongoose.model(`Section_${key}`, schema, key); // 3rd arg = exact collection name
}

// Remembers which sections were already saved once, so an emptied table stays empty
// instead of the page refilling its sample rows.
const metaSchema = new mongoose.Schema({ key: { type: String, unique: true }, count: Number }, { timestamps: true, versionKey: false });
const SectionMeta = mongoose.model('SectionMeta', metaSchema, 'section_meta');

module.exports = { SECTION_KEYS, models, SectionMeta };
