const express = require("express");
const router = express.Router();

const { recordPayment } = require("../controllers/paymentController");
const { protect, authorizeRoles } = require("../middleware/authMiddleware");

// Record payment (Admin only)
router.post("/", protect, authorizeRoles("admin"), recordPayment);

module.exports = router;