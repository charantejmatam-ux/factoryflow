
const express = require("express");
const router = express.Router();

const {
    getSalesRegister,
    getGSTSummary,
    getPurchaseRegister,
    getStockSummary,
    getStockLedgerReport,
    getProductionReport,
    getPaymentsReport,
    getOutstandingReport
} = require("../controllers/reportController");

const {
    protect,
    authorizeRoles
} = require("../middleware/authMiddleware");

router.get(
    "/sales",
    protect,
    authorizeRoles("admin", "accountant", "owner"),
    getSalesRegister
);
router.get(
    "/gst-summary",
    protect,
    authorizeRoles("admin", "accountant", "owner"),
    getGSTSummary
);
router.get(
    "/purchases",
    protect,
    authorizeRoles("admin", "accountant", "owner"),
    getPurchaseRegister
);
router.get(
    "/stock-summary",
    protect,
    authorizeRoles("admin", "accountant", "owner"),
    getStockSummary
);
router.get(
    "/stock-ledger",
    protect,
    authorizeRoles("admin", "accountant", "owner"),
    getStockLedgerReport
);
router.get(
    "/production",
    protect,
    authorizeRoles("admin", "accountant", "owner"),
    getProductionReport
);
router.get(
    "/payments",
    protect,
    authorizeRoles("admin", "accountant", "owner"),
    getPaymentsReport
);

router.get(
    "/outstanding",
    protect,
    authorizeRoles("admin", "accountant", "owner"),
    getOutstandingReport
);
router.get("/gst", protect, authorizeRoles("admin", "accountant", "owner"), getGSTSummary);
module.exports = router;
