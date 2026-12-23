const express = require("express");
const router = express.Router();

const {
    createProduct,
    getProducts
} = require("../controllers/productController");

const {
    protect,
    authorizeRoles
} = require("../middleware/authMiddleware");

// Add a product (Admin only)
router.post(
    "/",
    protect,
    authorizeRoles("admin"),
    createProduct
);

// Get all products (Admin only)
// Get all products (Admin and Production)
router.get(
    "/",
    protect,
    authorizeRoles("admin", "production"),
    getProducts
);
module.exports = router;