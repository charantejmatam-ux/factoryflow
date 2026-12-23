
const Purchase = require("../models/Purchase");
const RawMaterial = require("../models/RawMaterial");
const StockLedger = require("../models/StockLedger");
const StockLot = require("../models/StockLot");
const mongoose = require("mongoose");


const addPurchase = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        const {
            rawMaterialId,
            supplier,
            quantity,
            ratePerUnitPaisa
        } = req.body;

        // Validate purchase details
        if (
            !rawMaterialId ||
            !mongoose.isValidObjectId(rawMaterialId) ||
            typeof supplier !== "string" ||
            !supplier.trim() ||
            quantity === undefined ||
            !Number.isFinite(Number(quantity)) ||
            Number(quantity) <= 0 ||
            !Number.isSafeInteger(Number(ratePerUnitPaisa)) ||
            Number(ratePerUnitPaisa) < 0
        ) {
            return res.status(400).json({
                message: "Please provide valid purchase details"
            });
        }

        const purchaseQuantity = Number(quantity);
        const rate = Number(ratePerUnitPaisa);

        // Allow maximum 3 decimal places in quantity
        const quantityScaled = Math.round(purchaseQuantity * 1000);

        if (
            !Number.isSafeInteger(quantityScaled) ||
            quantityScaled <= 0 ||
            Math.abs(purchaseQuantity - quantityScaled / 1000) > 1e-9
        ) {
            return res.status(400).json({
                message: "Quantity must have at most 3 decimal places"
            });
        }

        // Calculate total amount in integer paisa
        const amountNumerator = quantityScaled * rate;

        if (!Number.isSafeInteger(amountNumerator)) {
            return res.status(400).json({
                message: "Purchase amount is too large"
            });
        }

        const totalAmount = Math.round(amountNumerator / 1000);

        if (!Number.isSafeInteger(totalAmount)) {
            return res.status(400).json({
                message: "Purchase amount is too large"
            });
        }

        await session.withTransaction(async () => {

            // 1. Find existing material inside transaction
            const material = await RawMaterial.findById(rawMaterialId)
                .session(session);

            if (!material) {
                const error = new Error("Raw material not found");
                error.statusCode = 404;
                throw error;
            }

            // 2. Create purchase record
            const purchase = new Purchase({
                rawMaterial: material._id,
                supplier: supplier.trim(),
                quantity: purchaseQuantity,
                unit: material.unit,
                ratePerUnitPaisa: rate,
                totalAmountPaisa: totalAmount,
                createdBy: req.user.id
            });

            await purchase.save({ session });

            // 3. Create stock ledger entry
            const ledger = new StockLedger({
                itemModel: "RawMaterial",
                item: material._id,
                transactionType: "purchase",
                quantityChange: purchaseQuantity,
                unit: material.unit,
                sourceType: "purchase",
                sourceId: purchase._id,
                createdBy: req.user.id,
                notes: "Purchase of existing material"
            });

            await ledger.save({ session });

            // 4. Create stock lot for FIFO costing
const stockLot = new StockLot({
    rawMaterial: material._id,
    sourceType: "purchase",
    sourceId: purchase._id,
    supplier: supplier.trim(),
    originalQuantity: purchaseQuantity,
    remainingQuantity: purchaseQuantity,
    unit: material.unit,
    ratePerUnitPaisa: rate,
    receivedAt: purchase.createdAt,
    createdBy: req.user.id
});

await stockLot.save({ session });
        });

        res.status(201).json({
            message: "Purchase recorded and stock updated successfully",
            totalAmountPaisa: totalAmount,
            totalAmountRupees: totalAmount / 100
        });

    } catch (error) {
        res.status(error.statusCode || 500).json({
            message: error.message
        });

    } finally {
        await session.endSession();
    }
};
const repairPurchaseStockLot = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        const { purchaseId } = req.body;

        if (!mongoose.isValidObjectId(purchaseId)) {
            return res.status(400).json({
                message: "Valid purchase ID is required"
            });
        }

        let result;

        await session.withTransaction(async () => {
            const purchase = await Purchase.findById(purchaseId)
                .session(session);

            if (!purchase) {
                const error = new Error("Purchase not found");
                error.statusCode = 404;
                throw error;
            }

            const existingLot = await StockLot.findOne({
                sourceType: "purchase",
                sourceId: purchase._id
            }).session(session);

            if (existingLot) {
                result = {
                    message: "StockLot already exists for this purchase"
                };
                return;
            }

            const stockLot = new StockLot({
                rawMaterial: purchase.rawMaterial,
                sourceType: "purchase",
                sourceId: purchase._id,
                supplier: purchase.supplier,
                originalQuantity: purchase.quantity,
                remainingQuantity: purchase.quantity,
                unit: purchase.unit,
                ratePerUnitPaisa: purchase.ratePerUnitPaisa,
                receivedAt: purchase.createdAt,
                createdBy: purchase.createdBy
            });

            await stockLot.save({ session });

            result = {
                message: "Missing StockLot created successfully",
                stockLot
            };
        });

        res.status(200).json(result);

    } catch (error) {
        res.status(error.statusCode || 500).json({
            message: error.message
        });

    } finally {
        await session.endSession();
    }
};
module.exports = {
    addPurchase,
    repairPurchaseStockLot
};
