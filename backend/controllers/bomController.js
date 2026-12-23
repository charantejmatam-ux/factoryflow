
const mongoose = require("mongoose");
const BOM = require("../models/BOM");
const Product = require("../models/Product");
const RawMaterial = require("../models/RawMaterial");

const createBOM = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        const {
            productId,
            materials,
            expectedOutput
        } = req.body;

        // 1. Validate basic details
        if (
            !mongoose.isValidObjectId(productId) ||
            !Array.isArray(materials) ||
            materials.length === 0 ||
            !Number.isFinite(Number(expectedOutput)) ||
            Number(expectedOutput) <= 0
        ) {
            return res.status(400).json({
                message: "Please provide valid BOM details"
            });
        }

        // 2. Validate material entries
        const materialIds = [];

        for (const item of materials) {
            if (
                !mongoose.isValidObjectId(item.rawMaterial) ||
                !Number.isFinite(Number(item.quantity)) ||
                Number(item.quantity) <= 0
            ) {
                return res.status(400).json({
                    message: "Invalid material details"
                });
            }

            const quantity = Number(item.quantity);
            const scaledQuantity = Math.round(quantity * 1000);

            if (
                !Number.isSafeInteger(scaledQuantity) ||
                Math.abs(quantity - scaledQuantity / 1000) > 1e-9
            ) {
                return res.status(400).json({
                    message: "Material quantity must have at most 3 decimal places"
                });
            }

            materialIds.push(item.rawMaterial);
        }

        // 3. Prevent duplicate materials
        if (new Set(materialIds.map(id => id.toString())).size !== materialIds.length) {
            return res.status(400).json({
                message: "Duplicate materials are not allowed"
            });
        }

        let createdBOM;

        await session.withTransaction(async () => {

            // 4. Check whether product exists
            const product = await Product.findById(productId)
                .session(session);

            if (!product) {
                const error = new Error("Product not found");
                error.statusCode = 404;
                throw error;
            }

            // 5. Check whether all materials exist
            const existingMaterials = await RawMaterial.find({
                _id: { $in: materialIds }
            }).session(session);

            if (existingMaterials.length !== materials.length) {
                const error = new Error("One or more materials were not found");
                error.statusCode = 404;
                throw error;
            }

            // 6. Verify material units
            const materialMap = new Map(
                existingMaterials.map(item => [item._id.toString(), item])
            );

            for (const item of materials) {
                const existingMaterial = materialMap.get(
                    item.rawMaterial.toString()
                );

                if (item.unit !== existingMaterial.unit) {
                    const error = new Error(
                        `Incorrect unit for ${existingMaterial.name}`
                    );
                    error.statusCode = 400;
                    throw error;
                }
            }

            // 7. Find the latest BOM version
            const latestBOM = await BOM.findOne({ product: productId })
                .sort({ version: -1 })
                .session(session);

            const nextVersion = latestBOM ? latestBOM.version + 1 : 1;

            // 8. Deactivate previous active BOM
            await BOM.updateMany(
                { product: productId, isActive: true },
                { $set: { isActive: false } },
                { session }
            );

            // 9. Create new BOM
            createdBOM = new BOM({
                product: productId,
                version: nextVersion,
                materials: materials.map(item => ({
                    rawMaterial: item.rawMaterial,
                    quantity: Number(item.quantity),
                    unit: item.unit
                })),
                expectedOutput: Number(expectedOutput),
                isActive: true,
                createdBy: req.user.id
            });

            await createdBOM.save({ session });
        });

        res.status(201).json({
            message: "BOM created successfully",
            bom: createdBOM
        });

    } catch (error) {
        res.status(error.statusCode || 500).json({
            message: error.message
        });

    } finally {
        await session.endSession();
    }
};


const getBOMs = async (req, res) => {
    try {
        const boms = await BOM.find()
            .populate("product")
            .populate("materials.rawMaterial")
            .sort({ createdAt: -1 });

        res.status(200).json({
            count: boms.length,
            boms
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};


const getBOMById = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({
                message: "Invalid BOM ID"
            });
        }

        const bom = await BOM.findById(req.params.id)
            .populate("product")
            .populate("materials.rawMaterial");

        if (!bom) {
            return res.status(404).json({
                message: "BOM not found"
            });
        }

        res.status(200).json(bom);

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};


module.exports = {
    createBOM,
    getBOMs,
    getBOMById
};
