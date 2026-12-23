const mongoose = require("mongoose");

const purchaseSchema = new mongoose.Schema({
    rawMaterial: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "RawMaterial",
        required: true
    },

    supplier: {
        type: String,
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
    },

    ratePerUnitPaisa: {
        type: Number,
        required: true,
        min: 0,
        validate: Number.isSafeInteger
    },

    totalAmountPaisa: {
        type: Number,
        required: true,
        min: 0,
        validate: Number.isSafeInteger
    },

    purchaseDate: {
        type: Date,
        default: Date.now
    },

    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    }

}, { timestamps: true });

const Purchase = mongoose.model("Purchase", purchaseSchema);

module.exports = Purchase;