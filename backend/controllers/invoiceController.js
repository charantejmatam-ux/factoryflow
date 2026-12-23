
const mongoose = require("mongoose");

const Invoice = require("../models/Invoice");
const Order = require("../models/Order");
const Company = require("../models/Company");

const generateInvoiceNumber = require("../utils/invoiceNumber");
const calculateGST = require("../utils/gstCalculator");

// Generate GST invoice (Admin only)
const generateInvoice = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        const { orderId } = req.body;

        if (!mongoose.isValidObjectId(orderId)) {
            return res.status(400).json({
                message: "Invalid order ID"
            });
        }

        session.startTransaction();

        // 1. Find approved order and its customer/products
        const order = await Order.findById(orderId)
            .populate("customer")
            .populate("items.product")
            .session(session);

        if (!order) {
            throw new Error("Order not found");
        }

        if (order.status !== "approved") {
            throw new Error("Only approved orders can be invoiced");
        }

        // 2. Check whether invoice already exists
        const existingInvoice = await Invoice.findOne({
            order: order._id
        }).session(session);

        if (existingInvoice) {
            throw new Error("Invoice already exists for this order");
        }

        // 3. Get factory details
        const company = await Company.findOne({
            companyKey: "main"
        }).session(session);

        if (!company) {
            throw new Error("Company details not found");
        }

        if (!company.gstin) {
            throw new Error("Factory GSTIN is required");
        }

        // 4. Get customer details
        const customer = order.customer;

        if (!customer) {
            throw new Error("Customer details not found");
        }

        // 5. Determine supply type
        const supplyType =
            company.stateCode === customer.stateCode
                ? "intra_state"
                : "inter_state";

        // 6. Generate invoice number
        const { invoiceNumber, financialYear } =
            await generateInvoiceNumber(session);

        let invoiceItems = [];

        let totalTaxableValuePaisa = 0;
        let totalCgstPaisa = 0;
        let totalSgstPaisa = 0;
        let totalIgstPaisa = 0;

        // 7. Calculate GST for every product
        for (const item of order.items) {

            const product = item.product;

            if (!product) {
                throw new Error("Product details not found");
            }

            const taxableValuePaisa =
                item.unitPricePaisa * item.quantity;

            if (!Number.isSafeInteger(taxableValuePaisa)) {
                throw new Error("Invalid taxable value");
            }

            const gst = calculateGST({
                taxableValuePaisa,
                gstRate: product.gstRate,
                sellerStateCode: company.stateCode,
                buyerStateCode: customer.stateCode
            });

            invoiceItems.push({
                product: product._id,
                productName: product.name,
                hsnCode: product.hsnCode,
                quantity: item.quantity,
                unitPricePaisa: item.unitPricePaisa,
                taxableValuePaisa,
                gstRate: product.gstRate,
                cgstPaisa: gst.cgstPaisa,
                sgstPaisa: gst.sgstPaisa,
                igstPaisa: gst.igstPaisa
            });

            totalTaxableValuePaisa += taxableValuePaisa;
            totalCgstPaisa += gst.cgstPaisa;
            totalSgstPaisa += gst.sgstPaisa;
            totalIgstPaisa += gst.igstPaisa;
        }

        const totalAmountPaisa =
            totalTaxableValuePaisa +
            totalCgstPaisa +
            totalSgstPaisa +
            totalIgstPaisa;

        if (!Number.isSafeInteger(totalAmountPaisa)) {
            throw new Error("Invoice total exceeds safe calculation limit");
        }

        // 8. Save invoice
        const invoiceData = {
            invoiceNumber,
            financialYear,
            order: order._id,

            seller: {
                name: company.name,
                gstin: company.gstin,
                address: company.address,
                state: company.state,
                stateCode: company.stateCode
            },

            buyer: {
                name: customer.name,
                gstin: customer.gstin || null,
                address: customer.address,
                state: customer.state,
                stateCode: customer.stateCode
            },

            placeOfSupply: customer.state,
            supplyType,

            items: invoiceItems,

            taxableValuePaisa: totalTaxableValuePaisa,
            cgstPaisa: totalCgstPaisa,
            sgstPaisa: totalSgstPaisa,
            igstPaisa: totalIgstPaisa,
            totalAmountPaisa,

            issuedBy: req.user.id
        };

        const [invoice] = await Invoice.create(
            [invoiceData],
            { session }
        );

        await session.commitTransaction();

        res.status(201).json({
            message: "GST invoice generated successfully",
            invoice
        });

    } catch (error) {

        if (session.inTransaction()) {
            await session.abortTransaction();
        }

        const clientErrors = [
            "Order not found",
            "Only approved orders can be invoiced",
            "Invoice already exists for this order",
            "Company details not found",
            "Factory GSTIN is required",
            "Customer details not found",
            "Product details not found"
        ];

        const statusCode =
            clientErrors.includes(error.message) ? 400 : 500;

        res.status(statusCode).json({
            message: error.message
        });

    } finally {
        await session.endSession();
    }
};

module.exports = { generateInvoice };
