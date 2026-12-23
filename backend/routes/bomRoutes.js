
const express = require("express");
const router = express.Router();

const {
    createBOM,
    getBOMs,
    getBOMById
} = require("../controllers/bomController");

const {
    protect,
    authorizeRoles
} = require("../middleware/authMiddleware");

router.post(
    "/",
    protect,
    authorizeRoles("admin"),
    createBOM
);

router.get(
    "/",
    protect,
    authorizeRoles("admin", "production", "accountant", "owner"),
    getBOMs
);

router.get(
    "/:id",
    protect,
    authorizeRoles("admin", "production", "accountant", "owner"),
    getBOMById
);

module.exports = router;
