const Order = require("../models/Order");
const Customer = require("../models/Customer");
const Product = require("../models/Product");
const mongoose = require("mongoose");
const StockLedger = require("../models/StockLedger");
// 1. Get all orders (Admin only)
const getOrders = async (req, res) => {
    try {
        const orders = await Order.find()
            .populate("salesman", "name email")
            .sort({ createdAt: -1 });

        res.status(200).json(orders);

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};
// 2. Approve an order (Admin only)
const approveOrder = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        let approvedOrder;

        await session.withTransaction(async () => {

            const order = await Order.findById(req.params.id).session(session);

            if (!order) {
                const error = new Error("Order not found");
                error.statusCode = 404;
                throw error;
            }

            if (order.status !== "pending") {
                const error = new Error("Only pending orders can be approved");
                error.statusCode = 400;
                throw error;
            }

            // Combine quantities if the same product appears more than once
            const requestedProducts = new Map();

            for (const item of order.items) {
                const productId = item.product.toString();

                requestedProducts.set(
                    productId,
                    (requestedProducts.get(productId) || 0) + item.quantity
                );
            }

            // Check finished-goods stock
            for (const [productId, requestedQuantity] of requestedProducts) {

                // Lock product to coordinate with production and dispatch
                const lockProduct = await Product.updateOne(
                    { _id: productId },
                    { $inc: { stockVersion: 1 } },
                    { session }
                );

                if (lockProduct.modifiedCount !== 1) {
                    throw new Error("Product not found or stock lock failed");
                }

                const stock = await StockLedger.aggregate([
                    {
                        $match: {
                            itemModel: "Product",
                            item: new mongoose.Types.ObjectId(productId)
                        }
                    },
                    {
                        $group: {
                            _id: null,
                            currentStock: { $sum: "$quantityChange" }
                        }
                    }
                ]).session(session);

                const availableStock =
                    stock.length > 0 ? stock[0].currentStock : 0;

                if (availableStock < requestedQuantity) {
                    const error = new Error("Insufficient finished-goods stock");
                    error.statusCode = 400;
                    error.availableStock = availableStock;
                    error.requestedQuantity = requestedQuantity;
                    error.shortage = requestedQuantity - availableStock;
                    throw error;
                }
            }

            order.status = "approved";
            order.reviewedBy = req.user.id;
            order.reviewedAt = new Date();

            await order.save({ session });

            approvedOrder = order;
        });

        res.status(200).json({
            message: "Order approved successfully",
            order: approvedOrder
        });

    } catch (error) {
        res.status(error.statusCode || 500).json({
            message: error.message,
            availableStock: error.availableStock,
            requestedQuantity: error.requestedQuantity,
            shortage: error.shortage
        });
    } finally {
        await session.endSession();
    }
};

// 3. Reject an order (Admin only)
const rejectOrder = async (req, res) => {
    try {
        const order = await Order.findById(req.params.id);

        if (!order) {
            return res.status(404).json({
                message: "Order not found"
            });
        }

        if (order.status !== "pending") {
            return res.status(400).json({
                message: "Only pending orders can be rejected"
            });
        }

        order.status = "rejected";
        order.reviewedBy = req.user.id;
        order.reviewedAt = new Date();

        await order.save();

        res.status(200).json({
            message: "Order rejected successfully",
            order
        });

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};
// 0. Create a new order (Salesman only)

const createOrder = async (req, res) => {
    try {
        const { orderNumber, customerId, items } = req.body;

        // 1. Validate basic order details
        if (!orderNumber || !customerId || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({
                message: "Please provide order number, customer and items"
            });
        }

        if (!mongoose.Types.ObjectId.isValid(customerId)) {
            return res.status(400).json({
                message: "Invalid customer ID"
            });
        }

        // 2. Find customer
        const customer = await Customer.findById(customerId);

        if (!customer) {
            return res.status(404).json({
                message: "Customer not found"
            });
        }

        let totalAmountPaisa = 0;
        let orderItems = [];
        let usedProducts = new Set();

        // 3. Process each product
        for (let item of items) {

            const { productId, quantity } = item;

            if (
                !mongoose.Types.ObjectId.isValid(productId) ||
                !Number.isSafeInteger(quantity) ||
                quantity <= 0
            ) {
                return res.status(400).json({
                    message: "Invalid product ID or quantity"
                });
            }

            if (usedProducts.has(productId)) {
                return res.status(400).json({
                    message: "Duplicate products are not allowed in an order"
                });
            }

            usedProducts.add(productId);

            // Fetch actual product from database
            const product = await Product.findById(productId);

            if (!product) {
                return res.status(404).json({
                    message: `Product not found: ${productId}`
                });
            }

            // 4. Calculate price using database price
            const unitPricePaisa = product.sellingPricePaisa;
            const totalPricePaisa = unitPricePaisa * quantity;

            if (!Number.isSafeInteger(totalPricePaisa)) {
                return res.status(400).json({
                    message: "Order amount exceeds safe calculation limit"
                });
            }

            totalAmountPaisa += totalPricePaisa;

            if (!Number.isSafeInteger(totalAmountPaisa)) {
                return res.status(400).json({
                    message: "Order total exceeds safe calculation limit"
                });
            }

            orderItems.push({
                product: product._id,
                productName: product.name,
                quantity,
                unitPricePaisa,
                totalPricePaisa
            });
        }

        // 5. Save order
        const order = await Order.create({
            orderNumber,
            customer: customer._id,
            customerName: customer.name,
            salesman: req.user.id,
            items: orderItems,
            totalAmountPaisa,
            status: "pending"
        });

        res.status(201).json({
            message: "Order submitted successfully",
            order
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};


module.exports = {
    createOrder,
    getOrders,
    approveOrder,
    rejectOrder
};