
const express = require("express");
const router = express.Router();

const mongoose = require("mongoose");
const Medicine = require("../models/Medicine");
const pharmacistAuth = require("../middleware/authMiddleware");

const allowedFields = [
  "name",
  "description",
  "category",
  "price",
  "stock",
  "image",
  "requiresPrescription",
  "isAvailable",
];

function getMedicineData(body) {
  const data = {};

  for (const field of allowedFields) {
    if (body[field] !== undefined) {
      data[field] = body[field];
    }
  }

  return data;
}

// GET ALL MEDICINES - PUBLIC
router.get("/", async (req, res) => {
  try {
    const { search, category, sort } = req.query;

    const filter = { isAvailable: true };

    if (category && category !== "All") {
      filter.category = category;
    }

    if (search && search.trim()) {
      const safeSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

      filter.$or = [
        { name: { $regex: safeSearch, $options: "i" } },
        { category: { $regex: safeSearch, $options: "i" } },
        { description: { $regex: safeSearch, $options: "i" } },
      ];
    }

    let sortOption = { name: 1 };

    if (sort === "price-low") {
      sortOption = { price: 1 };
    } else if (sort === "price-high") {
      sortOption = { price: -1 };
    } else if (sort === "name") {
      sortOption = { name: 1 };
    }

    const medicines = await Medicine.find(filter).sort(sortOption);

    return res.status(200).json({
      success: true,
      count: medicines.length,
      medicines,
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to fetch medicines.",
    });
  }
});

// GET ONE MEDICINE - PUBLIC
router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid medicine ID.",
      });
    }

    const medicine = await Medicine.findOne({
      _id: req.params.id,
      isAvailable: true,
    });

    if (!medicine) {
      return res.status(404).json({
        success: false,
        message: "Medicine not found or unavailable.",
      });
    }

    return res.status(200).json({
      success: true,
      medicine,
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to fetch medicine.",
    });
  }
});

// ADD MEDICINE - PHARMACIST ONLY
router.post("/", pharmacistAuth, async (req, res) => {
  try {
    const data = getMedicineData(req.body);

    if (!data.name || !data.category || data.price === undefined) {
      return res.status(400).json({
        success: false,
        message: "Name, category and price are required.",
      });
    }

    const medicine = await Medicine.create(data);

    return res.status(201).json({
      success: true,
      message: "Medicine added successfully.",
      medicine,
    });

  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
});

// UPDATE MEDICINE - PHARMACIST ONLY
router.put("/:id", pharmacistAuth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid medicine ID.",
      });
    }

    const data = getMedicineData(req.body);

    if (Object.keys(data).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided for update.",
      });
    }

    const medicine = await Medicine.findByIdAndUpdate(
      req.params.id,
      { $set: data },
      { new: true, runValidators: true }
    );

    if (!medicine) {
      return res.status(404).json({
        success: false,
        message: "Medicine not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Medicine updated successfully.",
      medicine,
    });

  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
});

// DEACTIVATE MEDICINE - PHARMACIST ONLY
router.delete("/:id", pharmacistAuth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid medicine ID.",
      });
    }

    const medicine = await Medicine.findByIdAndUpdate(
      req.params.id,
      { $set: { isAvailable: false } },
      { new: true }
    );

    if (!medicine) {
      return res.status(404).json({
        success: false,
        message: "Medicine not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Medicine removed from the customer catalogue.",
      medicine,
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to remove medicine.",
    });
  }
});

module.exports = router;
