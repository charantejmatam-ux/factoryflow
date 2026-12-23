
const mongoose = require("mongoose");
const Product = require("../models/Product");
const Dispatch = require("../models/Dispatch");
const Invoice = require("../models/Invoice");
const StockLedger = require("../models/StockLedger");

const createError = (message, statusCode) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const dispatchInvoice = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        const { invoiceId } = req.body;

        if (!mongoose.isValidObjectId(invoiceId)) {
            throw createError("Invalid invoice ID", 400);
        }

        let dispatch;

        // withTransaction automatically retries transient transaction errors
        await session.withTransaction(async () => {

            // 1. Find invoice
            const invoice = await Invoice.findById(invoiceId)
                .populate("order")
                .session(session);

            if (!invoice) {
                throw createError("Invoice not found", 404);
            }

            if (invoice.status !== "issued") {
                throw createError(
                    "Only issued invoices can be dispatched", 409
                );
            }

            // 2. Check existing dispatch
            const existingDispatch = await Dispatch.findOne({
                invoice: invoice._id
            }).session(session);

            if (existingDispatch) {
                throw createError(
                    "This invoice has already been dispatched", 409
                );
            }

            // 3. Check order
            const order = invoice.order;

            if (!order) {
                throw createError("Order not found", 404);
            }

            // 4. Prepare dispatch items
            const dispatchItems = [];

            for (const item of invoice.items) {
                dispatchItems.push({
                    product: item.product,
                    quantity: item.quantity
                });
            }

            // 5. Lock product and check finished-goods stock
            for (const item of dispatchItems) {

                const lockProduct = await Product.updateOne(
                    { _id: item.product },
                    { $inc: { stockVersion: 1 } },
                    { session }
                );

                if (lockProduct.modifiedCount !== 1) {
                    throw createError("Product not found", 404);
                }

                const stock = await StockLedger.aggregate([
                    {
                        $match: {
                            itemModel: "Product",
                            item: item.product
                        }
                    },
                    {
                        $group: {
                            _id: null,
                            currentStock: {
                                $sum: "$quantityChange"
                            }
                        }
                    }
                ]).session(session);

                const availableStock =
                    stock.length > 0 ? stock[0].currentStock : 0;

                if (availableStock < item.quantity) {
                    throw createError(
                        `Insufficient finished-goods stock. Available: ${availableStock}, Required: ${item.quantity}`,
                        409
                    );
                }
            }

            // 6. Create dispatch record
            const [newDispatch] = await Dispatch.create(
                [
                    {
                        invoice: invoice._id,
                        order: order._id,
                        customer: order.customer,
                        items: dispatchItems,
                        dispatchedBy: req.user.id
                    }
                ],
                { session }
            );

            dispatch = newDispatch;

            // 7. Create stock ledger entries
            const ledgerEntries = dispatchItems.map(item => ({
                itemModel: "Product",
                item: item.product,
                transactionType: "dispatch",
                quantityChange: -item.quantity,
                unit: "packet",
                sourceType: "dispatch",
                sourceId: dispatch._id,
                createdBy: req.user.id,
                notes: `Dispatch against invoice ${invoice.invoiceNumber}`
            }));

            await StockLedger.insertMany(
                ledgerEntries,
                { session }
            );
        });

        res.status(201).json({
            message: "Goods dispatched successfully",
            dispatch
        });

    } catch (error) {
        const statusCode =
            error.statusCode ||
            (error.code === 11000 ? 409 : 500);

        res.status(statusCode).json({
            message: error.message
        });

    } finally {
        await session.endSession();
    }
};

module.exports = { dispatchInvoice };
