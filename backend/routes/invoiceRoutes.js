
const express = require("express");
const router = express.Router();

const {
    generateInvoice
} = require("../controllers/invoiceController");

const {
    protect,
    authorizeRoles
} = require("../middleware/authMiddleware");

// Admin generates GST invoice for an approved order
router.post(
    "/generate",
    protect,
    authorizeRoles("admin"),
    generateInvoice
);

module.exports = router;
