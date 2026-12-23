
const mongoose = require("mongoose");

const rawMaterialSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            unique: true
        },

        category: {
            type: String,
            enum: ["raw_material", "packaging"],
            required: true
        },

        unit: {
            type: String,
            enum: ["kg", "g", "litre", "piece"],
            required: true
        },

        // Temporary: retained for migrating existing opening stock
        openingStock: {
            type: Number,
            min: 0,
            default: 0
        },

        purchaseRatePaisa: {
            type: Number,
            min: 0,
            validate: Number.isSafeInteger
        },

        supplier: {
            type: String,
            trim: true
        },

        reorderLevel: {
            type: Number,
            required: true,
            min: 0
        }
    },
    { timestamps: true }
);

const RawMaterial = mongoose.model("RawMaterial", rawMaterialSchema);

module.exports = RawMaterial;
