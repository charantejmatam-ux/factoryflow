
const mongoose = require("mongoose");

const stockLedgerSchema = new mongoose.Schema(
    {
        itemModel: {
            type: String,
            enum: ["RawMaterial", "Product"],
            required: true
        },

        item: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
            refPath: "itemModel"
        },

        transactionType: {
            type: String,
            enum: [
                "opening",
                "purchase",
                "production_issue",
                "production_output",
                "dispatch",
                "adjustment",
                "return"
            ],
            required: true
        },

        quantityChange: {
            type: Number,
            required: true,
            validate: {
                validator: value =>
                    Number.isFinite(value) && value !== 0,
                message: "Quantity change must be a non-zero number"
            }
        },

        unit: {
            type: String,
            required: true
        },

        sourceType: {
            type: String,
            enum: [
                "opening_balance",
                "purchase",
                "production_run",
                "dispatch",
                "adjustment",
                 "return"
            ],
            required: true
        },

        sourceId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        notes: {
            type: String,
            trim: true
        }
    },
    { timestamps: true }
);

stockLedgerSchema.index({ itemModel: 1, item: 1, createdAt: 1 });

const StockLedger = mongoose.model("StockLedger", stockLedgerSchema);

module.exports = StockLedger;
