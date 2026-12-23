
const Customer = require("../models/Customer");

// Create a new customer
const createCustomer = async (req, res) => {
    try {
        const {
            name,
            phone,
            email,
            address,
            state,
            stateCode,
            gstin,
            customerType
        } = req.body;

        const customer = await Customer.create({
            name,
            phone,
            email,
            address,
            state,
            stateCode,
            gstin,
            customerType
        });

        res.status(201).json({
            message: "Customer created successfully",
            customer
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Get all customers
const getCustomers = async (req, res) => {
    try {
        const customers = await Customer.find().sort({ createdAt: -1 });

        res.status(200).json(customers);

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = { createCustomer, getCustomers };
