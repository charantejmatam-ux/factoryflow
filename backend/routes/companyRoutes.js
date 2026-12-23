
const express = require("express");
const router = express.Router();

const {
    createCompany,
    getCompany,
    updateCompany
} = require("../controllers/companyController");

const { protect, authorizeRoles } = require("../middleware/authMiddleware");

// Admin creates company (only once)
router.post("/", protect, authorizeRoles("admin"), createCompany);

// Admin views company details
router.get("/", protect, authorizeRoles("admin"), getCompany);

// Admin updates company details
router.put("/", protect, authorizeRoles("admin"), updateCompany);

module.exports = router;
