const mongoose = require("mongoose");

const stockLotSchema = new mongoose.Schema(
    {
        rawMaterial: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "RawMaterial",
            required: true
        },

        sourceType: {
            type: String,
            enum: ["opening_balance", "purchase"],
            required: true
        },

        sourceId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },

        supplier: {
            type: String,
            default: "Opening Stock",
            trim: true
        },

        originalQuantity: {
            type: Number,
            required: true,
            min: 0
        },

        remainingQuantity: {
            type: Number,
            required: true,
            min: 0
        },

        unit: {
            type: String,
            required: true
        },

        ratePerUnitPaisa: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        },

        receivedAt: {
            type: Date,
            default: Date.now
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    { timestamps: true }
);

stockLotSchema.index({ rawMaterial: 1, receivedAt: 1 });

const StockLot = mongoose.model("StockLot", stockLotSchema);

module.exports = StockLot;