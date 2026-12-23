const mongoose = require("mongoose");

const BOM = require("../models/BOM");
const Product = require("../models/Product");
const RawMaterial = require("../models/RawMaterial");
const StockLot = require("../models/StockLot");
const StockLedger = require("../models/StockLedger");
const ProductionRun = require("../models/ProductionRun");
const { consumeStockFIFO } = require("../utils/fifoConsumption");
const startProduction = async (req, res) => {
    try {
        const { productId, batchCount } = req.body;

        // Validate product ID
        if (!mongoose.isValidObjectId(productId)) {
            return res.status(400).json({
                message: "Invalid product ID"
            });
        }
if (
    !Number.isSafeInteger(batchCount) ||
    batchCount <= 0
) {
    return res.status(400).json({
        message: "Batch count must be a positive integer"
    });
}
        // Find product
        const product = await Product.findById(productId);

        if (!product) {
            return res.status(404).json({
                message: "Product not found"
            });
        }

        // Find active BOM
        const bom = await BOM.findOne({
            product: productId,
            isActive: true
        }).populate("materials.rawMaterial");

        if (!bom) {
            return res.status(404).json({
                message: "Active BOM not found for this product"
            });
        }

       const plannedMaterials = bom.materials.map((material) => {
    return {
        rawMaterial: material.rawMaterial._id,
        materialName: material.rawMaterial.name,
        quantity: material.quantity * batchCount,
        unit: material.unit
    };
});

const expectedOutput = bom.expectedOutput * batchCount;

const stockAvailability = await Promise.all(
    plannedMaterials.map(async (material) => {

        const lots = await StockLot.find({
    rawMaterial: material.rawMaterial,
    remainingQuantity: { $gt: 0 }
}).sort({ receivedAt: 1, _id: 1 });

        const availableQuantity = lots.reduce(
            (total, lot) => total + lot.remainingQuantity,
            0
        );

        return {
            materialName: material.materialName,
            requiredQuantity: material.quantity,
            availableQuantity,
            unit: material.unit,
            sufficient: availableQuantity >= material.quantity
        };
    })
);

const canStartProduction = stockAvailability.every(
    material => material.sufficient
);
res.status(200).json({
    message: "Production plan generated successfully",
    product,
    bomVersion: bom.version,
    batchCount,
    plannedMaterials,
    expectedOutput,
    stockAvailability,
    canStartProduction
});

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};
const completeProduction = async (req, res) => {
    const session = await mongoose.startSession();

    try {
       const {
    productId,
    batchCount,
    actualMaterials,
    packagingUsage,
    actualGoodOutput,
    labourCostPaisa,
    powerGasCostPaisa
} = req.body;
        // 1. Validate product ID
        if (!mongoose.isValidObjectId(productId)) {
            return res.status(400).json({
                message: "Invalid product ID"
            });
        }
if (
    !Number.isSafeInteger(labourCostPaisa) ||
    labourCostPaisa < 0 ||
    !Number.isSafeInteger(powerGasCostPaisa) ||
    powerGasCostPaisa < 0
) {
    return res.status(400).json({
        message: "Labour and power/gas costs must be non-negative integer paisa values"
    });
}
        // 2. Validate batch count
        if (!Number.isSafeInteger(batchCount) || batchCount <= 0) {
            return res.status(400).json({
                message: "Batch count must be a positive integer"
            });
        }

        // 3. Validate actual output
        if (
            !Number.isSafeInteger(actualGoodOutput) ||
            actualGoodOutput <= 0
        ) {
            return res.status(400).json({
                message: "Actual good output must be a positive integer"
            });
        }

        // 4. Validate material arrays
        if (
            !Array.isArray(actualMaterials) ||
            !Array.isArray(packagingUsage)
        ) {
            return res.status(400).json({
                message: "Actual materials and packaging usage must be arrays"
            });
        }

        // 5. Validate quantities
        for (const material of actualMaterials) {
            if (
                !mongoose.isValidObjectId(material.rawMaterialId) ||
                !Number.isFinite(material.quantity) ||
                material.quantity <= 0 ||
                !Number.isInteger(material.quantity * 1000) ||
                !Number.isFinite(material.wastedQuantity ?? 0) ||
                (material.wastedQuantity ?? 0) < 0 ||
                (material.wastedQuantity ?? 0) > material.quantity
            ) {
                return res.status(400).json({
                    message: "Invalid actual material details"
                });
            }
        }

        for (const packaging of packagingUsage) {
            if (
                !mongoose.isValidObjectId(packaging.rawMaterialId) ||
                !Number.isFinite(packaging.quantity) ||
                packaging.quantity <= 0 ||
                !Number.isInteger(packaging.quantity * 1000) ||
                !Number.isFinite(packaging.damagedQuantity ?? 0) ||
                (packaging.damagedQuantity ?? 0) < 0 ||
                (packaging.damagedQuantity ?? 0) > packaging.quantity
            ) {
                return res.status(400).json({
                    message: "Invalid packaging details"
                });
            }
        }

       
        // 6. Find product
        const product = await Product.findById(productId);

        if (!product) {
            return res.status(404).json({
                message: "Product not found"
            });
        }

        // 7. Find active BOM
        const bom = await BOM.findOne({
            product: productId,
            isActive: true
        }).populate("materials.rawMaterial");

        if (!bom) {
            return res.status(404).json({
                message: "Active BOM not found"
            });
        }

        // 8. Separate BOM ingredients and packaging
        const bomRawMaterials = [];
        const bomPackaging = [];

        for (const material of bom.materials) {
            const rawMaterial = material.rawMaterial;

            if (!rawMaterial) {
                throw new Error("BOM contains an invalid material");
            }

            if (material.unit !== rawMaterial.unit) {
                throw new Error(
                    `Unit mismatch for ${rawMaterial.name}`
                );
            }

            const planned = {
                rawMaterial: rawMaterial._id,
                materialName: rawMaterial.name,
                quantity: material.quantity * batchCount,
                unit: material.unit
            };

            if (rawMaterial.category === "raw_material") {
                bomRawMaterials.push(planned);
            }
            else if (rawMaterial.category === "packaging") {
                bomPackaging.push(planned);
            }
            else {
                throw new Error(
                    `Invalid category for ${rawMaterial.name}`
                );
            }
        }

        // 9. Check submitted materials against BOM
        const rawIds = actualMaterials.map(
            item => item.rawMaterialId.toString()
        );

        const packagingIds = packagingUsage.map(
            item => item.rawMaterialId.toString()
        );

        const expectedRawIds = bomRawMaterials.map(
            item => item.rawMaterial.toString()
        );

        const expectedPackagingIds = bomPackaging.map(
            item => item.rawMaterial.toString()
        );

        // Check duplicate submissions
        if (new Set(rawIds).size !== rawIds.length) {
            throw new Error("Duplicate raw materials submitted");
        }

        if (new Set(packagingIds).size !== packagingIds.length) {
            throw new Error("Duplicate packaging items submitted");
        }

        // Check exact BOM material lists
        if (
            rawIds.length !== expectedRawIds.length ||
            !expectedRawIds.every(id => rawIds.includes(id))
        ) {
            const error = new Error(
    "Submitted raw materials do not match the BOM"
);
error.statusCode = 400;
throw error;
        }

        if (
            packagingIds.length !== expectedPackagingIds.length ||
            !expectedPackagingIds.every(id => packagingIds.includes(id))
        ) {
            const error = new Error(
    "Submitted packaging does not match the BOM"
);
error.statusCode = 400;
throw error;
        }

        // 10. Prepare planned output
        const plannedMaterials = [
            ...bomRawMaterials,
            ...bomPackaging
        ];
        const expectedOutput = bom.expectedOutput * batchCount;
        // Start transaction before modifying stock
// Start transaction with automatic retry handling
let productionResult;
await session.withTransaction(async () => {
    
// Lock product to prevent concurrent stock modifications
const lockProduct = await Product.updateOne(
    { _id: productId },
    { $inc: { stockVersion: 1 } },
    { session }
);

if (lockProduct.modifiedCount !== 1) {
    throw new Error("Product not found or stock lock failed");
}
// 11. Consume actual raw materials using FIFO
const consumedRawMaterials = [];

for (const material of actualMaterials) {
    const bomMaterial = bomRawMaterials.find(
        item => item.rawMaterial.toString() === material.rawMaterialId.toString()
    );

    const consumption = await consumeStockFIFO({
        rawMaterialId: material.rawMaterialId,
        requiredQuantity: material.quantity,
        unit: bomMaterial.unit,
        session
    });

    consumedRawMaterials.push({
        rawMaterial: material.rawMaterialId,
        materialName: bomMaterial.materialName,
        quantity: consumption.consumedQuantity,
        unit: bomMaterial.unit,
        totalCostPaisa: consumption.totalCostPaisa,
        wastedQuantity: material.wastedQuantity ?? 0,
        lotAllocations: consumption.lotAllocations
    });
}
// 12. Consume packaging using FIFO
const consumedPackaging = [];

for (const packaging of packagingUsage) {
    const bomMaterial = bomPackaging.find(
        item => item.rawMaterial.toString() === packaging.rawMaterialId.toString()
    );

    const consumption = await consumeStockFIFO({
        rawMaterialId: packaging.rawMaterialId,
        requiredQuantity: packaging.quantity,
        unit: bomMaterial.unit,
        session
    });

    consumedPackaging.push({
        rawMaterial: packaging.rawMaterialId,
        materialName: bomMaterial.materialName,
        plannedQuantity: bomMaterial.quantity,
        quantity: consumption.consumedQuantity,
        damagedQuantity: packaging.damagedQuantity ?? 0,
        unit: bomMaterial.unit,
        totalCostPaisa: consumption.totalCostPaisa,
        lotAllocations: consumption.lotAllocations
    });
}
const totalRawMaterialCostPaisa = consumedRawMaterials.reduce(
    (total, item) => total + item.totalCostPaisa,
    0
);

const totalPackagingCostPaisa = consumedPackaging.reduce(
    (total, item) => total + item.totalCostPaisa,
    0
);

const totalMaterialCostPaisa =
    totalRawMaterialCostPaisa + totalPackagingCostPaisa;
    const totalProductionCostPaisa =
    totalMaterialCostPaisa +
    labourCostPaisa +
    powerGasCostPaisa;

if (!Number.isSafeInteger(totalProductionCostPaisa)) {
    throw new Error("Total production cost exceeds safe integer limit");
}

const costPerPacketPaisa = Math.round(
    totalProductionCostPaisa / actualGoodOutput
);
// 13. Calculate planned vs actual consumption variance
const consumptionVariances = [];

for (const material of [...consumedRawMaterials, ...consumedPackaging]) {

    const plannedMaterial = [...bomRawMaterials, ...bomPackaging].find(
        item => item.rawMaterial.toString() === material.rawMaterial.toString()
    );

    const variancePercentage = Number(
        (
            ((material.quantity - plannedMaterial.quantity) /
                plannedMaterial.quantity) * 100
        ).toFixed(2)
    );

    consumptionVariances.push({
        rawMaterial: material.rawMaterial,
        materialName: material.materialName,
        plannedQuantity: plannedMaterial.quantity,
        actualQuantity: material.quantity,
        unit: material.unit,
        variancePercentage,
        isFlagged: Math.abs(variancePercentage) > 3
    });
}
const yieldVariancePercentage = Number(
    (((actualGoodOutput - expectedOutput) / expectedOutput) * 100).toFixed(2)
);

const yieldVarianceFlagged = Math.abs(yieldVariancePercentage) > 3;
// 13. Create production run
const productionRun = new ProductionRun({
    product: productId,
    bom: bom._id,
    bomVersion: bom.version,

    plannedMaterials,

    actualMaterials: consumedRawMaterials,

    packagingUsage: consumedPackaging,

    consumptionVariances,

    expectedOutput,
    actualGoodOutput,
    yieldVariancePercentage,
    yieldVarianceFlagged,
      labourCostPaisa,
    powerGasCostPaisa,
    totalMaterialCostPaisa,
    totalProductionCostPaisa,
    costPerPacketPaisa,


    productionDate: new Date(),
    supervisor: req.user.id,
    status: "completed"
});

await productionRun.save({ session });
        
// 14. Create raw material stock ledger entries
for (const material of consumedRawMaterials) {
    await StockLedger.create(
        [{
            itemModel: "RawMaterial",
            item: material.rawMaterial,
            transactionType: "production_issue",
            quantityChange: -material.quantity,
            unit: material.unit,
            sourceType: "production_run",
            sourceId: productionRun._id,
            createdBy: req.user.id,
            notes: `Raw material consumed for production run ${productionRun._id}`
        }],
        { session }
    );
}
// 15. Create packaging stock ledger entries
for (const packaging of consumedPackaging) {
    await StockLedger.create(
        [{
            itemModel: "RawMaterial",
            item: packaging.rawMaterial,
            transactionType: "production_issue",
            quantityChange: -packaging.quantity,
            unit: packaging.unit,
            sourceType: "production_run",
            sourceId: productionRun._id,
            createdBy: req.user.id,
            notes: `Packaging consumed for production run ${productionRun._id}`
        }],
        { session }
    );
}
       // 16. Add finished goods stock ledger entry
await StockLedger.create(
    [{
        itemModel: "Product",
        item: productId,
        transactionType: "production_output",
        quantityChange: actualGoodOutput,
        unit: "packet",
        sourceType: "production_run",
        sourceId: productionRun._id,
        createdBy: req.user.id,
        notes: `Finished goods produced in production run ${productionRun._id}`
    }],
    { session }
);
// Store result for response after transaction succeeds
productionResult = {
    productionRun,
    expectedOutput,
    actualGoodOutput,
    consumedRawMaterials,
    consumedPackaging
};
});

// 18. Send success response
return res.status(201).json({
    message: "Production completed successfully",
    productionRun: productionResult.productionRun,
    expectedOutput: productionResult.expectedOutput,
    actualGoodOutput: productionResult.actualGoodOutput,
    yieldVariance: Number(
        (
            ((productionResult.actualGoodOutput -
                productionResult.expectedOutput) /
                productionResult.expectedOutput) * 100
        ).toFixed(2)
    ),
    consumedRawMaterials: productionResult.consumedRawMaterials,
    consumedPackaging: productionResult.consumedPackaging
});

    } 
    catch (error) {
       const statusCode =
    error.statusCode ||
    (error.code === 11000 ? 409 : 500);
      res.status(statusCode).json({
    message: error.message
});
    } finally {
        await session.endSession();
    }
};


module.exports = {
    startProduction,
    completeProduction
};