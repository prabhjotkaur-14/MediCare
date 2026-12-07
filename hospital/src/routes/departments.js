const express = require("express");
const router = express.Router();

const { DEPARTMENTS } = require("../utils/queueLogic");

/** GET /api/departments — the fixed list of departments Page 3's dropdown offers. */
router.get("/", function (req, res) {
  res.json({ departments: DEPARTMENTS });
});

module.exports = router;
