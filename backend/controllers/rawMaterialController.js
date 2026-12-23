
// Create a new raw material

const RawMaterial = require("../models/RawMaterial");
const Purchase = require("../models/Purchase");
const StockLedger = require("../models/StockLedger");
const mongoose = require("mongoose");
const StockLot = require("../models/StockLot");
const Product = require("../models/Product");

const createRawMaterial = async (req, res) => {
    try {
        const {
            name,
            category,
            unit,
            openingStock,
            purchaseRatePaisa,
            supplier,
            reorderLevel
        } = req.body;

        const initialStock = openingStock === undefined
            ? 0
            : Number(openingStock);

        // Basic validation
        if (
            !name ||
            !category ||
            !unit ||
            !Number.isFinite(initialStock) ||
            initialStock < 0 ||
            (purchaseRatePaisa !== undefined &&
                (!Number.isSafeInteger(Number(purchaseRatePaisa)) ||
                    Number(purchaseRatePaisa) < 0)) ||
            (supplier !== undefined && typeof supplier !== "string") ||
            reorderLevel === undefined ||
            !Number.isFinite(Number(reorderLevel)) ||
            Number(reorderLevel) < 0
        ) {
            return res.status(400).json({
                message: "Please provide valid material details"
            });
        }

        // Check whether material already exists
        const existingMaterial = await RawMaterial.findOne({
            name: name.trim()
        });

        if (existingMaterial) {
            return res.status(400).json({
                message: "This material already exists"
            });
        }

        // Create material master only
        const material = new RawMaterial({
            name: name.trim(),
            category,
            unit,
            openingStock: initialStock,
            ...(purchaseRatePaisa !== undefined && {
                purchaseRatePaisa: Number(purchaseRatePaisa)
            }),
            ...(supplier !== undefined && { supplier: supplier.trim() }),
            reorderLevel: Number(reorderLevel)
        });

        await material.save();

        res.status(201).json({
            message: "Raw material created successfully",
            material
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(400).json({
                message: "This material already exists"
            });
        }

        res.status(500).json({
            message: error.message
        });
    }
};



// Get all raw materials
const getRawMaterials = async (req, res) => {
    try {
        const materials = await RawMaterial.find().sort({ createdAt: -1 });
        res.status(200).json(materials);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

const initializeOpeningStock = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        const { openingRatesPaisa } = req.body;

        if (
            !openingRatesPaisa ||
            typeof openingRatesPaisa !== "object" ||
            Array.isArray(openingRatesPaisa)
        ) {
            return res.status(400).json({
                message: "Please provide opening rates in paisa for each material"
            });
        }

        let initializedCount = 0;
        let lotsCreated = 0;

        await session.withTransaction(async () => {

            const materials = await RawMaterial.find().session(session);

            for (const material of materials) {

                if (material.openingStock <= 0) {
                    continue;
                }


                // Find an existing opening ledger entry
                const existingEntry = await StockLedger.findOne({
                    itemModel: "RawMaterial",
                    item: material._id,
                    transactionType: "opening"
                }).session(session);

                // Create ledger entry only if it does not exist
                if (!existingEntry) {

                    const ledger = new StockLedger({
                        itemModel: "RawMaterial",
                        item: material._id,
                        transactionType: "opening",
                        quantityChange: material.openingStock,
                        unit: material.unit,
                        sourceType: "opening_balance",
                        createdBy: req.user.id,
                        notes: "Initial opening stock"
                    });

                    await ledger.save({ session });
                    initializedCount++;
                }

                // Check whether the opening stock lot already exists
                const existingLot = await StockLot.findOne({
                    rawMaterial: material._id,
                    sourceType: "opening_balance",
                    sourceId: null
                }).session(session);

                // Create missing opening stock lot
                if (!existingLot) {

                    const rate = Number(
                        openingRatesPaisa[material._id.toString()]
                    );

                    if (
                        !Number.isSafeInteger(rate) ||
                        rate < 0
                    ) {
                        throw new Error(
                            `Valid opening rate in paisa required for ${material.name}`
                        );
                    }

                    const lot = new StockLot({
                        rawMaterial: material._id,
                        sourceType: "opening_balance",
                        sourceId: null,
                        supplier: "Opening Stock",
                        originalQuantity: material.openingStock,
                        remainingQuantity: material.openingStock,
                        unit: material.unit,
                        ratePerUnitPaisa: rate,
                        createdBy: req.user.id
                    });

                    await lot.save({ session });
                    lotsCreated++;
                }
            }
            const products = await Product.find().session(session);
console.log("Products found:", products.length);

for (const product of products) {
    console.log("Product:", product.name);
    console.log("Opening stock:", product.openingStock);
// for (const product of products) {

    if (product.openingStock <= 0) {
        continue;
    }

    const existingEntry = await StockLedger.findOne({
        itemModel: "Product",
        item: product._id,
        transactionType: "opening"
    }).session(session);
console.log("Existing opening entry:", existingEntry);
    if (!existingEntry) {
        const ledger = new StockLedger({
            itemModel: "Product",
            item: product._id,
            transactionType: "opening",
            quantityChange: product.openingStock,
            unit: product.unit,
            sourceType: "opening_balance",
            createdBy: req.user.id,
            notes: "Initial opening finished-goods stock"
        });

        await ledger.save({ session });
        initializedCount++;
    }
}
        });

        res.status(200).json({
            message: "Opening stock initialization completed",
            initializedCount,
            lotsCreated
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    } finally {
        await session.endSession();
    }
};


module.exports = {
    createRawMaterial,
    getRawMaterials,
    initializeOpeningStock
};
