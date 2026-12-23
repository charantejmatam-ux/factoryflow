
const express = require("express");
const router = express.Router();

const {
    createCustomer,
    getCustomers
} = require("../controllers/customerController");

const { protect, authorizeRoles } = require("../middleware/authMiddleware");

// Admin can add a customer
router.post(
    "/",
    protect,
    authorizeRoles("admin"),
    createCustomer
);

// Admin can view all customers
router.get(
    "/",
    protect,
    authorizeRoles("admin"),
    getCustomers
);

module.exports = router;
