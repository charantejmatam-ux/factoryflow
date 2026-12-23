const express = require("express");
const router = express.Router();

const {
    startProduction,
    completeProduction
} = require("../controllers/productionController");

const {
    protect,
    authorizeRoles
} = require("../middleware/authMiddleware");

// Generate production plan
router.post(
    "/start",
    protect,
    authorizeRoles("admin", "production"),
    startProduction
);
router.post(
    "/complete",
    protect,
    authorizeRoles("production", "admin"),
    completeProduction
);
module.exports = router;
