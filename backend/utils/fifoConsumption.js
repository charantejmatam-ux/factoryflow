const mongoose = require("mongoose");
const RawMaterial = require("../models/RawMaterial");
const StockLot = require("../models/StockLot");



const consumeStockFIFO = async ({
    rawMaterialId,
    requiredQuantity,
    unit,
    session
}) => {
    // 1. Validate input
    if (!mongoose.isValidObjectId(rawMaterialId)) {
        throw new Error("Invalid raw material ID");
    }

    if (!Number.isFinite(requiredQuantity) || requiredQuantity <= 0) {
        throw new Error("Required quantity must be positive");
    }

    if (!Number.isInteger(Math.round(requiredQuantity * 1000)) ||
        Math.abs(requiredQuantity * 1000 - Math.round(requiredQuantity * 1000)) > 0.000001) {
        throw new Error("Quantity can have at most 3 decimal places");
    }

    if (!session) {
        throw new Error("MongoDB transaction session is required");
    }

    // 2. Find raw material
    const material = await RawMaterial.findById(rawMaterialId)
        .session(session);

    if (!material) {
        throw new Error("Raw material not found");
    }

    if (material.unit !== unit) {
        throw new Error("Unit does not match raw material unit");
    }

    // 3. Fetch available stock lots in FIFO order
    const lots = await StockLot.find({
        rawMaterial: rawMaterialId,
        remainingQuantity: { $gt: 0 }
    })
        .sort({ receivedAt: 1, _id: 1 })
        .session(session);

    // 4. Calculate total available quantity
    const availableQuantity = lots.reduce(
        (total, lot) => total + Math.round(lot.remainingQuantity * 1000),
        0
    );

    const requiredQuantityMilli = Math.round(requiredQuantity * 1000);

    // 5. Check stock availability
    if (availableQuantity < requiredQuantityMilli) {
        throw new Error(
            `Insufficient stock. Available: ${availableQuantity / 1000} ${unit}, Required: ${requiredQuantity} ${unit}`
        );
    }

 
    // 6. Consume stock using FIFO
    let remainingRequired = requiredQuantityMilli;
    let totalCostPaisa = 0;
    const lotAllocations = [];

    for (const lot of lots) {

        if (remainingRequired === 0) {
            break;
        }

        // Convert lot quantity into thousandths
        const lotQuantityMilli = Math.round(
            lot.remainingQuantity * 1000
        );

        // How much can we consume from this lot?
        const consumedMilli = Math.min(
            lotQuantityMilli,
            remainingRequired
        );

        const consumedQuantity = consumedMilli / 1000;

        // Validate purchase rate
        if (!Number.isSafeInteger(lot.ratePerUnitPaisa)) {
            throw new Error("Invalid stock lot purchase rate");
        }

        // Calculate cost in paisa
        const costPaisa = Math.round(
            (consumedMilli * lot.ratePerUnitPaisa) / 1000
        );

        if (!Number.isSafeInteger(costPaisa)) {
            throw new Error("Material cost exceeds safe integer limit");
        }

        // Calculate remaining quantity in this lot
        const newRemainingMilli = lotQuantityMilli - consumedMilli;

        // Atomically update the lot inside the transaction
        const updatedLot = await StockLot.updateOne(
    {
        _id: lot._id,
        remainingQuantity: lot.remainingQuantity
    },
    {
        $set: {
            remainingQuantity: newRemainingMilli / 1000
        }
    },
    { session }
);

        if (updatedLot.modifiedCount !== 1) {
            throw new Error("Stock lot changed. Please retry production");
        }

        // Save consumption details
        lotAllocations.push({
            stockLot: lot._id,
            quantity: consumedQuantity,
            ratePerUnitPaisa: lot.ratePerUnitPaisa,
            costPaisa
        });

        totalCostPaisa += costPaisa;
        remainingRequired -= consumedMilli;
    }

    if (!Number.isSafeInteger(totalCostPaisa)) {
        throw new Error("Total material cost exceeds safe integer limit");
    }

    // 7. Return consumption details
    return {
        consumedQuantity: requiredQuantityMilli / 1000,
        totalCostPaisa,
        lotAllocations
    };

};

module.exports = { consumeStockFIFO };
