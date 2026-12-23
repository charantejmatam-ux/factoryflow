const Product = require("../models/Product");

const createProduct = async (req, res) => {
    try {
        const {
            name,
            packSize,
            packUnit,
            sellingPrice,
            gstRate,
            hsnCode
        } = req.body;

        const sellingPricePaisa = Math.round(
            Number(sellingPrice) * 100
        );

      const product = await Product.create({
    name,
    packSize,
    packUnit,
    sellingPricePaisa,
    gstRate,
    hsnCode
});

        res.status(201).json({
            message: "Product created successfully",
            product
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// 2. Get all products
const getProducts = async (req, res) => {
    try {
        const products = await Product.find().sort({ createdAt: -1 });

        res.status(200).json(products);

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

module.exports = {
    createProduct,
    getProducts
};