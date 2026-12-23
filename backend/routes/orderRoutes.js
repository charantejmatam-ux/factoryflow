const express = require("express");
const router = express.Router();

const {
    createOrder,
    getOrders,
    approveOrder,
    rejectOrder
} = require("../controllers/orderController");

const {
    protect,
    authorizeRoles
} = require("../middleware/authMiddleware");

// Salesman creates an order
router.post("/", protect, authorizeRoles("salesman"), createOrder);

// Admin views all orders
router.get("/", protect, authorizeRoles("admin"), getOrders);

// Admin approves an order
router.put("/:id/approve", protect, authorizeRoles("admin"), approveOrder);

// Admin rejects an order
router.put("/:id/reject", protect, authorizeRoles("admin"), rejectOrder);

module.exports = router;