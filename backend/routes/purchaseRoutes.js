
const express = require("express");
const router = express.Router();

const {
    addPurchase,
    repairPurchaseStockLot
} = require("../controllers/purchaseController");
const { protect, authorizeRoles } = require("../middleware/authMiddleware");

// Record a purchase for an existing raw material
router.post("/", protect, authorizeRoles("admin", "production"), addPurchase);

router.post(
    "/repair-stock-lot",
    protect,
    authorizeRoles("admin"),
    repairPurchaseStockLot
);
module.exports = router;
