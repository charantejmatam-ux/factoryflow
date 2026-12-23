
const Company = require("../models/Company");

// 1. Create company (Admin only)
const createCompany = async (req, res) => {
    try {
        const existingCompany = await Company.findOne({
            companyKey: "main"
        });

        if (existingCompany) {
            return res.status(409).json({
                message: "Company already exists. You can update it instead."
            });
        }

        const company = await Company.create({
            ...req.body,
            companyKey: "main"
        });

        res.status(201).json({
            message: "Company created successfully",
            company
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                message: "Company already exists"
            });
        }

        res.status(500).json({ message: error.message });
    }
};

// 2. Get company details
const getCompany = async (req, res) => {
    try {
        const company = await Company.findOne({
            companyKey: "main"
        });

        if (!company) {
            return res.status(404).json({
                message: "Company details not found"
            });
        }

        res.status(200).json(company);

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// 3. Update company details (Admin only)
const updateCompany = async (req, res) => {
    try {
        const allowedFields = [
            "name",
            "gstin",
            "address",
            "state",
            "stateCode",
            "phone",
            "email"
        ];

        const updates = {};

        for (let field of allowedFields) {
            if (req.body[field] !== undefined) {
                updates[field] = req.body[field];
            }
        }

        const company = await Company.findOneAndUpdate(
            { companyKey: "main" },
            { $set: updates },
            { new: true, runValidators: true }
        );

        if (!company) {
            return res.status(404).json({
                message: "Company details not found"
            });
        }

        res.status(200).json({
            message: "Company updated successfully",
            company
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = {
    createCompany,
    getCompany,
    updateCompany
};
