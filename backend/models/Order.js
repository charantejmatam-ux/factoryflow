
const mongoose = require("mongoose");

const orderSchema = new mongoose.Schema(
    {
        orderNumber: {
            type: String,
            required: true,
            unique: true
        },

        customer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Customer",
            required: true
        },

        customerName: {
            type: String,
            required: true
        },

        salesman: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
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

                quantity: {
                    type: Number,
                    required: true,
                    min: 1
                },

                unitPricePaisa: {
                    type: Number,
                    required: true,
                    min: 0,
                    validate: Number.isSafeInteger
                },

                totalPricePaisa: {
                    type: Number,
                    required: true,
                    min: 0,
                    validate: Number.isSafeInteger
                }
            }
        ],

        totalAmountPaisa: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        },

        status: {
            type: String,
            enum: ["pending", "approved", "rejected"],
            default: "pending"
        },

        reviewedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        },

        reviewedAt: {
            type: Date
        },

        rejectionReason: {
            type: String
        }
    },
    {
        timestamps: true
    }
);

const Order = mongoose.model("Order", orderSchema);

module.exports = Order;
