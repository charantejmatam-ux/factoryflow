
const express = require("express");
const router = express.Router();

const {
    generateInvoicePDF
} = require("../controllers/invoicePdfController");

const {
    protect,
    authorizeRoles
} = require("../middleware/authMiddleware");

router.get(
    "/:invoiceId/pdf",
    protect,
    authorizeRoles("admin", "accountant", "owner"),
    generateInvoicePDF
);

module.exports = router;
