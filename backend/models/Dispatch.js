
const mongoose = require("mongoose");

const dispatchSchema = new mongoose.Schema(
    {
        invoice: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Invoice",
            required: true,
            unique: true
        },
        order: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Order",
            required: true
        },
        customer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Customer",
            required: true
        },
        items: [
            {
                product: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "Product",
                    required: true
                },
                quantity: {
                    type: Number,
                    required: true,
                    min: 1
                }
            }
        ],
        dispatchedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        dispatchedAt: {
            type: Date,
            default: Date.now
        },
        notes: {
            type: String,
            trim: true
        }
    },
    { timestamps: true }
);

const Dispatch = mongoose.model("Dispatch", dispatchSchema);

module.exports = Dispatch;
