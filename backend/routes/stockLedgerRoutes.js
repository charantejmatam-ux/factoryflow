
const express = require("express");
const router = express.Router();

const {
    getStockLedger,
    getStockSummary
} = require("../controllers/stockLedgerController");

const { protect, authorizeRoles } = require("../middleware/authMiddleware");

// View all stock movements
router.get(
    "/",
    protect,
    authorizeRoles("admin", "production", "accountant", "owner"),
    getStockLedger
);

// View current stock balances
router.get(
    "/summary",
    protect,
    authorizeRoles("admin", "production", "accountant", "owner"),
    getStockSummary
);

module.exports = router;
