const express = require("express");
const router = express.Router();

const {
    createRawMaterial,
    getRawMaterials,
    initializeOpeningStock
} = require("../controllers/rawMaterialController");
const { protect, authorizeRoles } = require("../middleware/authMiddleware");

router.post("/", protect, authorizeRoles("admin"), createRawMaterial);
// Get all raw materials (Admin and Production)
router.get(
    "/",
    protect,
    authorizeRoles("admin", "production"),
    getRawMaterials
);
router.post(
    "/initialize-opening-stock",
    protect,
    authorizeRoles("admin"),
    initializeOpeningStock
);
module.exports = router;