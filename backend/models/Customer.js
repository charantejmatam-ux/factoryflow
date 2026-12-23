const mongoose = require("mongoose");

const customerSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        phone: {
            type: String,
            required: true,
            trim: true
        },
        email: {
            type: String,
            trim: true,
            lowercase: true
        },
        address: {
            type: String,
            required: true,
            trim: true
        },
        state: {
            type: String,
            required: true,
            trim: true
        },
        stateCode: {
            type: String,
            required: true,
            trim: true
        },
        gstin: {
            type: String,
            trim: true,
            uppercase: true
        },
        customerType: {
            type: String,
            enum: ["retailer", "distributor"],
            default: "retailer"
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("Customer", customerSchema);
