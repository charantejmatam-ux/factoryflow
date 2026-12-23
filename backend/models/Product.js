const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        packSize: {
            type: Number,
            required: true
        },

        packUnit: {
            type: String,
            enum: ["g", "kg"],
            required: true
        },

        sellingPricePaisa: {
    type: Number,
    required: true,
    min: 0,
    validate: {
        validator: Number.isSafeInteger,
        message: "Selling price must be a whole number of paisa"
    }
},

        gstRate: {
            type: Number,
            required: true
        },

        hsnCode: {
            type: String,
            required: true
        },

      unit: {
    type: String,
    default: "packet"
},

openingStock: {
    type: Number,
    default: 0,
    min: 0
},
stockVersion: {
    type: Number,
    default: 0,
    min: 0
}
    },
    { timestamps: true }
);

const Product = mongoose.model("Product", productSchema);

module.exports = Product;