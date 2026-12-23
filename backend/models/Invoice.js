
const mongoose = require("mongoose");

const invoiceSchema = new mongoose.Schema(
    {
        invoiceNumber: {
            type: String,
            required: true,
            unique: true
        },

        financialYear: {
            type: String,
            required: true
        },

        order: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order",
            required: true,
            unique: true
        },

        // Seller details snapshot
        seller: {
            name: { type: String, required: true },
            gstin: { type: String, required: true },
            address: { type: String, required: true },
            state: { type: String, required: true },
            stateCode: { type: String, required: true }
        },

        // Buyer details snapshot
        buyer: {
            name: { type: String, required: true },
            gstin: { type: String, default: null },
            address: { type: String, required: true },
            state: { type: String, required: true },
            stateCode: { type: String, required: true }
        },

        placeOfSupply: {
            type: String,
            required: true
        },

        supplyType: {
            type: String,
            enum: ["intra_state", "inter_state"],
            required: true
        },

        items: [
            {
                product: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "Product",
                    required: true
                },

                productName: {
                    type: String,
                    required: true
                },

                hsnCode: {
                    type: String,
                    required: true
                },

                quantity: {
                    type: Number,
                    required: true,
                    min: 1
                },

                unitPricePaisa: {
                    type: Number,
                    required: true,
                    validate: Number.isSafeInteger
                },

                taxableValuePaisa: {
                    type: Number,
                    required: true,
                    validate: Number.isSafeInteger
                },

                gstRate: {
                    type: Number,
                    required: true
                },

                cgstPaisa: {
                    type: Number,
                    default: 0,
                    validate: Number.isSafeInteger
                },

                sgstPaisa: {
                    type: Number,
                    default: 0,
                    validate: Number.isSafeInteger
                },

                igstPaisa: {
                    type: Number,
                    default: 0,
                    validate: Number.isSafeInteger
                }
            }
        ],

        taxableValuePaisa: {
            type: Number,
            required: true,
            validate: Number.isSafeInteger
        },

        cgstPaisa: {
            type: Number,
            default: 0,
            validate: Number.isSafeInteger
        },

        sgstPaisa: {
            type: Number,
            default: 0,
            validate: Number.isSafeInteger
        },

        igstPaisa: {
            type: Number,
            default: 0,
            validate: Number.isSafeInteger
        },

        totalAmountPaisa: {
            type: Number,
            required: true,
            validate: Number.isSafeInteger
        },

        status: {
            type: String,
            enum: ["issued", "cancelled"],
            default: "issued"
        },

        issuedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        issuedAt: {
            type: Date,
            default: Date.now
        }
    },
    { timestamps: true }
);

const Invoice = mongoose.model("Invoice", invoiceSchema);

module.exports = Invoice;
