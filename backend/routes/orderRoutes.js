
const express = require("express");
const router = express.Router();

const mongoose = require("mongoose");
const Order = require("../models/Order");
const Medicine = require("../models/Medicine");
const pharmacistAuth = require("../middleware/authMiddleware");

// PLACE ORDER
router.post("/", async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const { customerName, customerPhone, items } = req.body;

    const name = String(customerName || "").trim();
    const phone = String(customerPhone || "").trim();

    if (!name || !/^[6-9]\d{9}$/.test(phone)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid name and 10-digit Indian mobile number.",
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Your cart is empty.",
      });
    }

    // Combine duplicate medicines in the cart
    const quantities = new Map();

    for (const item of items) {
      if (
        !item.medicineId ||
        !mongoose.Types.ObjectId.isValid(item.medicineId) ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid medicine or quantity.",
        });
      }

      const id = String(item.medicineId);
      quantities.set(id, (quantities.get(id) || 0) + item.quantity);
    }

    let createdOrder;

    await session.withTransaction(async () => {
      const orderItems = [];
      let totalAmount = 0;

      for (const [medicineId, quantity] of quantities) {
        const medicine = await Medicine.findOne({
          _id: medicineId,
          isAvailable: true,
        }).session(session);

        if (!medicine) {
          throw new Error("A selected medicine is unavailable.");
        }

        if (medicine.stock < quantity) {
          throw new Error(`Not enough stock for ${medicine.name}.`);
        }

        const stockUpdate = await Medicine.updateOne(
          {
            _id: medicine._id,
            stock: { $gte: quantity },
            isAvailable: true,
          },
          {
            $inc: { stock: -quantity },
          },
          { session }
        );

        if (stockUpdate.modifiedCount !== 1) {
          throw new Error(
            `Stock changed for ${medicine.name}. Please try again.`
          );
        }

        orderItems.push({
          medicine: medicine._id,
          medicineName: medicine.name,
          quantity,
          price: medicine.price,
        });

        totalAmount += medicine.price * quantity;
      }

      const order = new Order({
        customerName: name,
        customerPhone: phone,
        items: orderItems,
        totalAmount,
      });

      await order.save({ session });
      createdOrder = order;
    });

    return res.status(201).json({
      success: true,
      message: "Order placed successfully!",
      order: createdOrder,
    });

  } catch (error) {
    return res.status(400).json({
      success: false,
      message: error.message || "Unable to place order.",
    });
  } finally {
    await session.endSession();
  }
});

// TRACK ORDER
router.post("/track", async (req, res) => {
  try {
    const { orderId, customerPhone } = req.body;

    const phone = String(customerPhone || "").trim();

    if (!orderId || !phone) {
      return res.status(400).json({
        success: false,
        message: "Enter your order ID and phone number.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
    }

    const order = await Order.findOne({
      _id: orderId,
      customerPhone: phone,
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "No order found. Please check your details.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Order found successfully!",
      order,
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to track order.",
    });
  }
});

// GET ALL ORDERS - PHARMACIST ONLY
router.get("/", pharmacistAuth, async (req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      orders,
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to fetch orders.",
    });
  }
});

// GET ONE ORDER - PHARMACIST ONLY
router.get("/:id", pharmacistAuth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
    }

    const order = await Order.findById(req.params.id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    return res.status(200).json({
      success: true,
      order,
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Unable to fetch order.",
    });
  }
});

// UPDATE ORDER STATUS - PHARMACIST ONLY
router.patch("/:id/status", pharmacistAuth, async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const { status } = req.body;

    const allowedStatuses = ["Packed", "Collected", "Cancelled"];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order status.",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
    }

    let updatedOrder;

    await session.withTransaction(async () => {
      const order = await Order.findById(req.params.id).session(session);

      if (!order) {
        throw new Error("Order not found.");
      }

      const allowedTransitions = {
        Placed: ["Packed", "Cancelled"],
        Packed: ["Collected", "Cancelled"],
        Collected: [],
        Cancelled: [],
      };

      if (!allowedTransitions[order.status]?.includes(status)) {
        throw new Error(
          `Cannot change order from ${order.status} to ${status}.`
        );
      }

      // Restore stock if the pharmacist cancels the order
      if (status === "Cancelled") {
        for (const item of order.items) {
          const restored = await Medicine.updateOne(
            { _id: item.medicine },
            { $inc: { stock: item.quantity } },
            { session }
          );

          if (restored.matchedCount !== 1) {
            throw new Error(
              `Could not restore stock for ${item.medicineName}.`
            );
          }
        }
      }

      order.status = status;
      await order.save({ session });

      updatedOrder = order;
    });

    return res.status(200).json({
      success: true,
      message: `Order status updated to ${status}.`,
      order: updatedOrder,
    });

  } catch (error) {
    const statusCode = error.message === "Order not found." ? 404 : 400;

    return res.status(statusCode).json({
      success: false,
      message: error.message || "Unable to update order.",
    });

  } finally {
    await session.endSession();
  }
});

module.exports = router;
