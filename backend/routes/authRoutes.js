const express = require("express");

const router = express.Router();

const {
    registerUser,
    loginUser,
    createUser
} = require("../controllers/authController");

const {
    protect,
    authorizeRoles
} = require("../middleware/authMiddleware");

router.post("/register", registerUser);

router.post("/login", loginUser);

// Admin and Owner can create employee accounts
router.post(
    "/create-user",
    protect,
    authorizeRoles("admin", "owner"),
    createUser
);

module.exports = router;