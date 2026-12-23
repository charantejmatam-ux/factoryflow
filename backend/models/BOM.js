
const mongoose = require("mongoose");

const bomSchema = new mongoose.Schema(
    {
        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true
        },

        version: {
            type: Number,
            required: true,
            min: 1
        },

        materials: [
            {
                rawMaterial: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "RawMaterial",
                    required: true
                },

                quantity: {
                    type: Number,
                    required: true,
                    min: 0.001
                },

                unit: {
                    type: String,
                    required: true
                }
            }
        ],

        expectedOutput: {
            type: Number,
            required: true,
            min: 0.001
        },

        isActive: {
            type: Boolean,
            default: true
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    { timestamps: true }
);

// A product cannot have duplicate BOM versions
bomSchema.index(
    { product: 1, version: 1 },
    { unique: true }
);

// Only one active BOM per product
bomSchema.index(
    { product: 1 },
    {
        unique: true,
        partialFilterExpression: { isActive: true }
    }
);

const BOM = mongoose.model("BOM", bomSchema);

module.exports = BOM;
