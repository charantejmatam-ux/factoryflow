
const express = require("express");
const router = express.Router();

const {
    dispatchInvoice
} = require("../controllers/dispatchController");

const {
    protect,
    authorizeRoles
} = require("../middleware/authMiddleware");

router.post(
    "/",
    protect,
    authorizeRoles("admin"),
    dispatchInvoice
);

module.exports = router;
