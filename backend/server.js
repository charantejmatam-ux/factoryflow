const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/db");

const authRoutes = require("./routes/authRoutes");
const orderRoutes = require("./routes/orderRoutes");
const invoicePdfRoutes = require("./routes/invoicePdfRoutes");
const productRoutes = require("./routes/productRoutes");
const customerRoutes = require("./routes/customerRoutes");
const rawMaterialRoutes = require("./routes/rawMaterialRoutes");
const stockLedgerRoutes = require("./routes/stockLedgerRoutes");
const purchaseRoutes = require("./routes/purchaseRoutes");
const productionRoutes = require("./routes/productionRoutes");
const bomRoutes = require("./routes/bomRoutes");
const companyRoutes = require("./routes/companyRoutes");
const invoiceRoutes = require("./routes/invoiceRoutes");
const dispatchRoutes = require("./routes/dispatchRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const reportRoutes = require("./routes/reportRoutes");

const {
    protect,
    authorizeRoles
} = require("./middleware/authMiddleware");

const app = express();

app.use(cors());
app.use(express.json());

connectDB();

// Authentication routes
app.use("/api/auth", authRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/invoices", invoicePdfRoutes);
app.use("/api/products", productRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/raw-materials", rawMaterialRoutes);
app.use("/api/stock-ledger", stockLedgerRoutes);
app.use("/api/purchases", purchaseRoutes);
app.use("/api/production", productionRoutes);
app.use("/api/boms", bomRoutes);
app.use("/api/company", companyRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/dispatch", dispatchRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/reports", reportRoutes);
// Protected route: all logged-in users
app.get("/api/profile", protect, (req, res) => {
    res.json({
        message: "Welcome to your profile",
        user: req.user
    });
});

// Admin only
app.get(
    "/api/admin",
    protect,
    authorizeRoles("admin"),
    (req, res) => {
        res.json({
            message: "Welcome Admin"
        });
    }
);

// Production or admin
app.get(
    "/api/production",
    protect,
    authorizeRoles("production", "admin"),
    (req, res) => {
        res.json({
            message: "Production access granted"
        });
    }
);

app.get("/", (req, res) => {
    res.send("FactoryFlow Backend is running!");
});

const PORT = process.env.PORT || 5000;


app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
