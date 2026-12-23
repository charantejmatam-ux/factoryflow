const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
    {
        invoice: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Invoice",
            required: true
        },

        customer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Customer",
            required: true
        },

        amountPaisa: {
            type: Number,
            required: true,
            min: 1,
            validate: Number.isSafeInteger
        },

        paymentMode: {
            type: String,
            enum: ["cash", "upi", "bank_transfer", "cheque"],
            required: true
        },

        receivedAt: {
            type: Date,
            default: Date.now
        },

        reference: {
            type: String,
            trim: true
        },

        receivedBy: {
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

module.exports = mongoose.model("Payment", paymentSchema);