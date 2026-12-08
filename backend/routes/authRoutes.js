
const express = require("express");
const jwt = require("jsonwebtoken");

const router = express.Router();

// Pharmacist Login
router.post("/login", (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: "Please enter username and password.",
      });
    }

    // Check pharmacist credentials from .env
    if (
      username !== process.env.PHARMACIST_USERNAME ||
      password !== process.env.PHARMACIST_PASSWORD
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid username or password.",
      });
    }

    // Generate secure login token
    const token = jwt.sign(
      {
        username: username,
        role: "pharmacist",
      },
      process.env.JWT_SECRET,
      { expiresIn: "8h" }
    );

    res.json({
      success: true,
      message: "Login successful!",
      token: token,
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Login failed.",
    });
  }
});

module.exports = router;
