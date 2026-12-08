
const mongoose = require("mongoose");
const dns = require("node:dns");

require("dotenv").config();

// Fix MongoDB DNS resolution
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const Medicine = require("../models/Medicine");

const medicines = [
  // PAIN RELIEF
  { name: "Paracetamol 500mg", description: "Pain and fever relief", category: "Pain Relief", price: 30, stock: 100 },
  { name: "Paracetamol 650mg", description: "Pain and fever relief", category: "Pain Relief", price: 40, stock: 100 },
  { name: "Ibuprofen 200mg", description: "Anti-inflammatory medicine", category: "Pain Relief", price: 35, stock: 60 },
  { name: "Diclofenac Gel", description: "External pain relief gel", category: "Pain Relief", price: 95, stock: 40 },
  { name: "Pain Relief Spray", description: "External pain relief spray", category: "Pain Relief", price: 120, stock: 40 },

  // VITAMINS
  { name: "Vitamin C Tablets", description: "Vitamin C supplement", category: "Vitamins", price: 120, stock: 50 },
  { name: "Vitamin D3 Tablets", description: "Vitamin D supplement", category: "Vitamins", price: 150, stock: 50 },
  { name: "Multivitamin Tablets", description: "Daily multivitamin supplement", category: "Vitamins", price: 180, stock: 60 },
  { name: "Vitamin B12 Tablets", description: "Vitamin B12 supplement", category: "Vitamins", price: 130, stock: 40 },
  { name: "Calcium Tablets", description: "Calcium supplement", category: "Vitamins", price: 110, stock: 50 },

  // DIGESTIVE CARE
  { name: "Antacid Tablets", description: "Acidity relief", category: "Digestive Care", price: 45, stock: 80 },
  { name: "ORS Sachet", description: "Oral rehydration salts", category: "Digestive Care", price: 20, stock: 100 },
  { name: "Digestive Enzyme Tablets", description: "Digestive enzyme supplement", category: "Digestive Care", price: 90, stock: 40 },
  { name: "Isabgol", description: "Psyllium fibre supplement", category: "Digestive Care", price: 140, stock: 30 },
  { name: "Antacid Suspension", description: "Liquid antacid product", category: "Digestive Care", price: 110, stock: 40 },

  // ALLERGY CARE
  { name: "Cetirizine 10mg", description: "Antihistamine medicine", category: "Allergy Care", price: 25, stock: 60 },
  { name: "Loratadine 10mg", description: "Antihistamine medicine", category: "Allergy Care", price: 45, stock: 50 },
  { name: "Saline Nasal Spray", description: "Nasal saline solution", category: "Allergy Care", price: 85, stock: 40 },
  { name: "Calamine Lotion", description: "External skin soothing lotion", category: "Allergy Care", price: 75, stock: 35 },
  { name: "Anti-allergy Eye Drops", description: "Eye drops requiring pharmacist verification", category: "Allergy Care", price: 90, stock: 30, requiresPrescription: true },

  // FIRST AID
  { name: "Adhesive Bandages", description: "First aid bandages", category: "First Aid", price: 35, stock: 100 },
  { name: "Cotton Roll", description: "Medical cotton roll", category: "First Aid", price: 50, stock: 50 },
  { name: "Gauze Pads", description: "Sterile gauze pads", category: "First Aid", price: 60, stock: 50 },
  { name: "Antiseptic Liquid", description: "External antiseptic solution", category: "First Aid", price: 95, stock: 40 },
  { name: "Medical Tape", description: "First aid medical tape", category: "First Aid", price: 30, stock: 60 },

  // PERSONAL CARE
  { name: "Hand Sanitizer", description: "Hand hygiene sanitizer", category: "Personal Care", price: 55, stock: 80 },
  { name: "Digital Thermometer", description: "Digital body thermometer", category: "Personal Care", price: 180, stock: 25 },
  { name: "Disposable Face Masks", description: "Disposable protective masks", category: "Personal Care", price: 50, stock: 100 },
  { name: "Hand Wash", description: "Liquid hand wash", category: "Personal Care", price: 90, stock: 50 },
  { name: "Surgical Gloves", description: "Disposable examination gloves", category: "Personal Care", price: 80, stock: 50 },

  // SKIN CARE
  { name: "Aloe Vera Gel", description: "Skin moisturising gel", category: "Skin Care", price: 110, stock: 40 },
  { name: "Moisturising Lotion", description: "Daily skin moisturiser", category: "Skin Care", price: 160, stock: 40 },
  { name: "Petroleum Jelly", description: "Skin protection jelly", category: "Skin Care", price: 65, stock: 60 },
  { name: "Sunscreen SPF 30", description: "Sun protection lotion", category: "Skin Care", price: 220, stock: 30 },
  { name: "Gentle Face Wash", description: "Daily facial cleanser", category: "Skin Care", price: 130, stock: 40 },

  // MEDICAL SUPPLIES
  { name: "Blood Pressure Monitor", description: "Digital BP monitoring device", category: "Medical Supplies", price: 1200, stock: 10 },
  { name: "Glucometer", description: "Blood glucose monitoring device", category: "Medical Supplies", price: 850, stock: 15 },
  { name: "Glucose Test Strips", description: "Compatible glucose test strips", category: "Medical Supplies", price: 450, stock: 20 },
  { name: "Hot Water Bag", description: "Reusable hot water bag", category: "Medical Supplies", price: 180, stock: 25 },
  { name: "Nebulizer Mask", description: "Replacement nebulizer mask", category: "Medical Supplies", price: 120, stock: 20 },
];

async function seedMedicines() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing from backend/.env");
    }

    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB Connected!");

    for (const medicine of medicines) {
      await Medicine.findOneAndUpdate(
        { name: medicine.name },
        {
          $set: {
            ...medicine,
            isAvailable: true,
          },
          $setOnInsert: {
            image: "",
          },
        },
        {
          upsert: true,
          returnDocument: "after",
          runValidators: true,
        }
      );
    }

    console.log(`${medicines.length} medicines added/updated successfully!`);
  } catch (error) {
    console.error("Seeding failed:", error.message);
  } finally {
    await mongoose.disconnect();
    console.log("Database connection closed.");
  }
}

seedMedicines();
