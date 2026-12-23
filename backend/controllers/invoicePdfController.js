
const PDFDocument = require("pdfkit");
const Invoice = require("../models/Invoice");

const generateInvoicePDF = async (req, res) => {
    try {
        const { invoiceId } = req.params;

        const invoice = await Invoice.findById(invoiceId);

        if (!invoice) {
            return res.status(404).json({
                message: "Invoice not found"
            });
        }

        const doc = new PDFDocument({
            size: "A4",
            margin: 50
        });

        res.setHeader(
            "Content-Type",
            "application/pdf"
        );

        res.setHeader(
            "Content-Disposition",
            `attachment; filename=${invoice.invoiceNumber.replace(/\//g, "-")}.pdf`
        );

        doc.pipe(res);

        // Invoice heading
        doc
            .fontSize(22)
            .font("Helvetica-Bold")
            .text("TAX INVOICE", {
                align: "center"
            });

        doc.moveDown();

        // Seller details
        doc
            .fontSize(12)
            .font("Helvetica-Bold")
            .text(invoice.seller.name);

        doc
            .fontSize(10)
            .font("Helvetica")
            .text(invoice.seller.address);

        doc.text(`GSTIN: ${invoice.seller.gstin}`);

        doc.moveDown();

        // Invoice details
        doc.text(`Invoice Number: ${invoice.invoiceNumber}`);
        doc.text(
            `Invoice Date: ${new Date(invoice.issuedAt).toLocaleDateString("en-IN")}`
        );

        doc.moveDown();

        // Buyer details
        doc.text(`Buyer: ${invoice.buyer.name}`);
        doc.text(`Buyer Address: ${invoice.buyer.address}`);
        doc.text(`Buyer GSTIN: ${invoice.buyer.gstin || "N/A"}`);

        doc.moveDown();

        // Product table heading
        doc.font("Helvetica-Bold").fontSize(10);

        const headerY = doc.y;

        doc.text("Product", 50, headerY, { width: 150 });
        doc.text("HSN", 200, headerY, { width: 50 });
        doc.text("Qty", 260, headerY, { width: 40 });
        doc.text("Rate", 310, headerY, { width: 70 });
        doc.text("Taxable", 390, headerY, { width: 100 });

        doc.moveDown(2);

        // Product rows
        doc.font("Helvetica").fontSize(9);

        for (const item of invoice.items) {
            const y = doc.y;

            doc.text(item.productName, 50, y, { width: 150 });
            doc.text(item.hsnCode, 200, y, { width: 50 });
            doc.text(String(item.quantity), 260, y, { width: 40 });

            doc.text(
                `Rs. ${(item.unitPricePaisa / 100).toFixed(2)}`,
                310,
                y,
                { width: 70 }
            );

            doc.text(
                `Rs. ${(item.taxableValuePaisa / 100).toFixed(2)}`,
                390,
                y,
                { width: 100 }
            );

            doc.moveDown(1.5);
        }

        doc.moveDown();

        // GST summary
        doc.font("Helvetica-Bold").fontSize(11);
        doc.text("Tax Summary");

        doc.moveDown();

        doc.font("Helvetica").fontSize(10);

        doc.text(
            `Taxable Amount: Rs. ${(invoice.totalTaxableValuePaisa / 100).toFixed(2)}`
        );

        doc.text(
            `CGST: Rs. ${(invoice.totalCgstPaisa / 100).toFixed(2)}`
        );

        doc.text(
            `SGST: Rs. ${(invoice.totalSgstPaisa / 100).toFixed(2)}`
        );

        doc.text(
            `IGST: Rs. ${(invoice.totalIgstPaisa / 100).toFixed(2)}`
        );

        doc.moveDown();

        // Grand total
        doc.font("Helvetica-Bold").fontSize(13);

        doc.text(
            `Grand Total: Rs. ${(invoice.totalAmountPaisa / 100).toFixed(2)}`
        );

        // Finish PDF
        doc.end();

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

module.exports = { generateInvoicePDF };
