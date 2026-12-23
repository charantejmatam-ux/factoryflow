const mongoose = require("mongoose");

const companySchema = new mongoose.Schema(
    {
        companyKey: {
    type: String,
    default: "main",
    unique: true,
    immutable: true
},
        name: {
            type: String,
            required: true
        },
        gstin: {
            type: String,
            required: true,
            uppercase: true
        },
        address: {
            type: String,
            required: true
        },
        state: {
            type: String,
            required: true
        },
        stateCode: {
            type: String,
            required: true
        },
        phone: String,
        email: String
    },
    { timestamps: true }
);

const Company = mongoose.model("Company", companySchema);

module.exports = Company;