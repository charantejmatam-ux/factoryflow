const mongoose = require("mongoose");
const Payment = require("../models/Payment");
const Invoice = require("../models/Invoice");

const recordPayment = async (req, res) => {
    const session = await mongoose.startSession();

    try {
        const { invoiceId, amountPaisa, paymentMode, reference, notes } = req.body;

        if (!mongoose.isValidObjectId(invoiceId)) {
            return res.status(400).json({
                message: "Invalid invoice ID"
            });
        }

        if (!Number.isSafeInteger(amountPaisa) || amountPaisa <= 0) {
            return res.status(400).json({
                message: "Payment amount must be a positive integer in paisa"
            });
        }

        if (!["cash", "upi", "bank_transfer", "cheque"].includes(paymentMode)) {
            return res.status(400).json({
                message: "Invalid payment mode"
            });
        }

        let paymentResult;

        await session.withTransaction(async () => {

            const invoice = await Invoice.findById(invoiceId).session(session);

            if (!invoice) {
                throw new Error("Invoice not found");
            }

            if (invoice.status !== "issued") {
                throw new Error("Payment can only be recorded against an issued invoice");
            }

            const payments = await Payment.find({
                invoice: invoice._id
            }).session(session);

            const totalPaidPaisa = payments.reduce(
                (total, payment) => total + payment.amountPaisa,
                0
            );

            const outstandingPaisa = invoice.totalAmountPaisa - totalPaidPaisa;

            if (amountPaisa > outstandingPaisa) {
                const error = new Error("Payment exceeds outstanding amount");
                error.statusCode = 400;
                error.outstandingPaisa = outstandingPaisa;
                throw error;
            }

            const [payment] = await Payment.create(
                [{
                    invoice: invoice._id,
                   customer: (await invoice.populate("order")).order.customer,
                    amountPaisa,
                    paymentMode,
                    reference,
                    notes,
                    receivedBy: req.user.id
                }],
                { session }
            );

            paymentResult = {
                payment,
                totalPaidPaisa: totalPaidPaisa + amountPaisa,
                outstandingPaisa: outstandingPaisa - amountPaisa
            };
        });

        res.status(201).json({
            message: "Payment recorded successfully",
            ...paymentResult
        });

    } catch (error) {
        res.status(error.statusCode || 500).json({
            message: error.message,
            outstandingPaisa: error.outstandingPaisa
        });
    } finally {
        await session.endSession();
    }
};

module.exports = { recordPayment };