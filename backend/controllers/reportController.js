
const Order = require("../models/Order");
const Invoice = require("../models/Invoice");
const Purchase = require("../models/Purchase");
const StockLedger = require("../models/StockLedger");
const ProductionRun = require("../models/ProductionRun");
const Payment = require("../models/Payment");
const getSalesRegister = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        let filter = {
            status: "issued"
        };

        if (startDate || endDate) {
            filter.issuedAt = {};

            if (startDate) {
                filter.issuedAt.$gte = new Date(startDate);
            }

            if (endDate) {
                const nextDay = new Date(endDate);
                nextDay.setDate(nextDay.getDate() + 1);

                filter.issuedAt.$lt = nextDay;
            }
        }

        const invoices = await Invoice.find(filter)
            .sort({ issuedAt: -1 })
            .select(
                "invoiceNumber issuedAt buyer items totalTaxableValuePaisa totalCgstPaisa totalSgstPaisa totalIgstPaisa totalAmountPaisa status"
            );
if (req.query.format === "csv") {
    let csv = "Invoice Number,Date,Customer,Taxable Value,CGST,SGST,IGST,Total Amount\n";

    for (const invoice of invoices) {
        const taxableValue = invoice.items.reduce(
            (sum, item) => sum + item.taxableValuePaisa,
            0
        );

        const cgst = invoice.items.reduce(
            (sum, item) => sum + item.cgstPaisa,
            0
        );

        const sgst = invoice.items.reduce(
            (sum, item) => sum + item.sgstPaisa,
            0
        );

        const igst = invoice.items.reduce(
            (sum, item) => sum + item.igstPaisa,
            0
        );

        csv += [
            invoice.invoiceNumber,
            invoice.issuedAt.toISOString().split("T")[0],
            `"${invoice.buyer.name}"`,
            taxableValue / 100,
            cgst / 100,
            sgst / 100,
            igst / 100,
            invoice.totalAmountPaisa / 100
        ].join(",") + "\n";
    }

    res.header("Content-Type", "text/csv");
    res.attachment("sales-register.csv");

    return res.send(csv);
}
        res.status(200).json({
            count: invoices.length,
            invoices
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

const getGSTSummary = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        let match = {
            status: "issued"
        };

        if (startDate || endDate) {
            match.issuedAt = {};

            if (startDate) {
                match.issuedAt.$gte = new Date(startDate);
            }

            if (endDate) {
                const nextDay = new Date(endDate);
                nextDay.setDate(nextDay.getDate() + 1);

                match.issuedAt.$lt = nextDay;
            }
        }

        const summary = await Invoice.aggregate([
            {
                $match: match
            },
         
{
    $group: {
        _id: null,
        totalInvoices: { $sum: 1 },

        taxableValuePaisa: {
            $sum: {
                $sum: "$items.taxableValuePaisa"
            }
        },

        cgstPaisa: {
            $sum: {
                $sum: "$items.cgstPaisa"
            }
        },

        sgstPaisa: {
            $sum: {
                $sum: "$items.sgstPaisa"
            }
        },

        igstPaisa: {
            $sum: {
                $sum: "$items.igstPaisa"
            }
        },

        totalAmountPaisa: {
            $sum: "$totalAmountPaisa"
        }
    }
}

        ]);

        const gstData = summary[0] || {
    totalInvoices: 0,
    taxableValuePaisa: 0,
    cgstPaisa: 0,
    sgstPaisa: 0,
    igstPaisa: 0,
    totalAmountPaisa: 0
};

if (req.query.format === "csv") {
    const csv = [
        "Total Invoices,Taxable Value,CGST,SGST,IGST,Total Amount",
        [
            gstData.totalInvoices,
            gstData.taxableValuePaisa / 100,
            gstData.cgstPaisa / 100,
            gstData.sgstPaisa / 100,
            gstData.igstPaisa / 100,
            gstData.totalAmountPaisa / 100
        ].join(",")
    ].join("\n");

    res.header("Content-Type", "text/csv");
    res.attachment("gst-summary.csv");

    return res.send(csv);
}

res.status(200).json({
    summary: gstData
});

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

const getPurchaseRegister = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        let filter = {};

        if (startDate || endDate) {
            filter.createdAt = {};

            if (startDate) {
                filter.createdAt.$gte = new Date(startDate);
            }

            if (endDate) {
                const nextDay = new Date(endDate);
                nextDay.setDate(nextDay.getDate() + 1);

                filter.createdAt.$lt = nextDay;
            }
        }

        const purchases = await Purchase.find(filter)
    .populate("rawMaterial", "name")
    .sort({ createdAt: -1 });

        if (req.query.format === "csv") {

    const csvRows = [
      "Purchase Date,Raw Material,Supplier,Quantity,Unit,Rate Per Unit,Total Amount"
    ];

   purchases.forEach((purchase) => {
    csvRows.push([
        purchase.purchaseDate,
        purchase.rawMaterial?.name || "",
        purchase.supplier,
        purchase.quantity,
        purchase.unit,
        purchase.ratePerUnitPaisa / 100,
        purchase.totalAmountPaisa / 100
    ].join(","));
});

    const csv = csvRows.join("\n");

    res.header("Content-Type", "text/csv");
    res.attachment("purchase-register.csv");

    return res.send(csv);
}

res.status(200).json({
    count: purchases.length,
    purchases
});

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};

const getStockSummary = async (req, res) => {
    try {
        const summary = await StockLedger.aggregate([
            {
                $group: {
                    _id: {
                        item: "$item",
                        itemModel: "$itemModel"
                    },
                    currentStock: {
                        $sum: "$quantityChange"
                    },
                    unit: {
                        $last: "$unit"
                    }
                }
            },
            {
    $lookup: {
        from: "rawmaterials",
        localField: "_id.item",
        foreignField: "_id",
        as: "rawMaterialDetails"
    }
},
{
    $lookup: {
        from: "products",
        localField: "_id.item",
        foreignField: "_id",
        as: "productDetails"
    }
},
{
    $project: {
        _id: 0,
        item: "$_id.item",
         rawMaterialDetails: 1,
        itemModel: "$_id.itemModel",
        itemName: {
            $cond: [
                { $eq: ["$_id.itemModel", "RawMaterial"] },
                { $arrayElemAt: ["$rawMaterialDetails.name", 0] },
                { $arrayElemAt: ["$productDetails.name", 0] }
            ]
        },
        currentStock: 1,
       
        unit: 1
    }
},
          {
    $project: {
        _id: 0,
        item: 1,
        itemModel: 1,
        itemName: 1,
        currentStock: 1,
        unit: 1
    }
}
        ]);
if (req.query.format === "csv") {
   let csv = "Item Name,Item Model,Current Stock,Unit\n";

    for (const item of summary) {
        csv += [
            item.itemName,
            item.itemModel,
            item.currentStock,
            item.unit
        ].join(",") + "\n";
    }

    res.header("Content-Type", "text/csv");
    res.attachment("stock-summary.csv");

    return res.send(csv);
}
        res.status(200).json({
            count: summary.length,
            stock: summary
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
};
const getStockLedgerReport = async (req, res) => {
    try {
        // 1. Get date filters
        const { startDate, endDate } = req.query;

        // 2. Create filter
        let filter = {};

        if (startDate || endDate) {
            filter.createdAt = {};

            if (startDate) {
                filter.createdAt.$gte = new Date(startDate);
            }

            if (endDate) {
                const nextDay = new Date(endDate);
                nextDay.setDate(nextDay.getDate() + 1);
                filter.createdAt.$lt = nextDay;
            }
        }

        // 3. Fetch movements
     const movements = await StockLedger.find(filter)
    .populate("item", "name")
    .populate("createdBy", "name")
    .sort({ createdAt: -1 });
        // 4. Send response
    // 4. CSV Export
if (req.query.format === "csv") {

    const headers = [
        "Date",
        "Item Name",
        "Item Model",
        "Transaction Type",
        "Quantity Change",
        "Unit",
        "Source Type",
        "Notes",
        "Created By"
    ];

    const rows = movements.map(movement => {
        return [
            movement.createdAt?.toISOString(),
            movement.item?.name,
            movement.itemModel,
            movement.transactionType,
            movement.quantityChange,
            movement.unit,
            movement.sourceType,
            movement.notes,
            movement.createdBy?.name
        ];
    });

    const csv = [
        headers,
        ...rows
    ]
    .map(row =>
        row.map(value =>
            `"${String(value ?? "").replace(/"/g, '""')}"`
        ).join(",")
    )
    .join("\n");

    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
        "Content-Disposition",
        'attachment; filename="stock-ledger.csv"'
    );

    return res.status(200).send(csv);
}

// 5. Normal JSON response
res.status(200).json({
    count: movements.length,
    movements
});

    } catch (error) {
        res.status(500).json({
            message: "Error generating stock ledger report",
            error: error.message
        });
    }
};
const getProductionReport = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        let filter = {};

        if (startDate || endDate) {
            filter.productionDate = {};

            if (startDate) {
                filter.productionDate.$gte = new Date(startDate);
            }

            if (endDate) {
                let nextDay = new Date(endDate);
                nextDay.setDate(nextDay.getDate() + 1);

                filter.productionDate.$lt = nextDay;
            }
        }

    const runs = await ProductionRun.find(filter)
    .populate("product", "name")
    .sort({ productionDate: -1 });

const updatedRuns = runs.map(run => {
    const data = run.toObject();

    return {
        ...data,
       consumptionVariances:
    data.consumptionVariances?.length > 0
        ? data.consumptionVariances
        : [
            ...data.actualMaterials,
            ...data.packagingUsage
        ].map(material => {
            const planned = data.plannedMaterials.find(
                item =>
                    item.rawMaterial.toString() ===
                    material.rawMaterial.toString()
            );

            if (!planned) {
                return null;
            }

            const actualQuantity =
                material.quantity + (material.wastedQuantity || material.damagedQuantity || 0);

            const variancePercentage = Number(
                (
                    ((actualQuantity - planned.quantity) /
                        planned.quantity) * 100
                ).toFixed(2)
            );

            return {
                materialName: material.materialName,
                plannedQuantity: planned.quantity,
                actualQuantity,
                unit: material.unit,
                variancePercentage,
                isFlagged: Math.abs(variancePercentage) > 3
            };
        }).filter(Boolean),
        yieldVariancePercentage:
            data.yieldVariancePercentage ??
            Number(
                (((data.actualGoodOutput - data.expectedOutput) /
                    data.expectedOutput) * 100).toFixed(2)
            )
    };
});

if (req.query.format === "csv") {

    const headers = [
        "Product",
        "Production Date",
        "Expected Output",
        "Actual Good Output",
        "Yield Variance %",
        "Yield Flagged",
        "Material Variances",
        "Material Cost",
        "Labour Cost",
        "Power/Gas Cost",
        "Total Production Cost",
        "Cost Per Packet"
    ];

    const rows = updatedRuns.map(run => {

        const materialDetails = run.consumptionVariances
            .map(item =>
                `${item.materialName}: Planned ${item.plannedQuantity}, Actual ${item.actualQuantity} ${item.unit}, Variance ${item.variancePercentage}%`
            )
            .join(" | ");

        return [
            run.product?.name,
            run.productionDate?.toISOString(),
            run.expectedOutput,
            run.actualGoodOutput,
            run.yieldVariancePercentage,
            Math.abs(run.yieldVariancePercentage) > 3 ? "Yes" : "No",
            materialDetails,
            (run.totalMaterialCostPaisa / 100).toFixed(2),
            (run.labourCostPaisa / 100).toFixed(2),
            (run.powerGasCostPaisa / 100).toFixed(2),
            (run.totalProductionCostPaisa / 100).toFixed(2),
            (run.costPerPacketPaisa / 100).toFixed(2)
        ];
    });

    const csv = [
        headers,
        ...rows
    ]
    .map(row =>
        row.map(value =>
            `"${String(value ?? "").replace(/"/g, '""')}"`
        ).join(",")
    )
    .join("\n");

    res.setHeader("Content-Type", "text/csv");
    res.setHeader(
        "Content-Disposition",
        'attachment; filename="production-report.csv"'
    );

    return res.status(200).send(csv);
}

        res.status(200).json({
            count: runs.length,
           productionRuns: updatedRuns
        });

    } catch (error) {
        res.status(500).json({
            message: "Failed to generate production report",
            error: error.message
        });
    }
};
const getPaymentsReport = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        let paymentFilter = {};

        if (startDate || endDate) {
            paymentFilter.receivedAt = {};

            if (startDate) {
                paymentFilter.receivedAt.$gte = new Date(startDate);
            }

            if (endDate) {
                let nextDay = new Date(endDate);
                nextDay.setDate(nextDay.getDate() + 1);

                paymentFilter.receivedAt.$lt = nextDay;
            }
        }

        const payments = await Payment.find(paymentFilter)
            .populate("customer", "name")
            .populate("invoice", "invoiceNumber totalAmountPaisa")
            .sort({ receivedAt: -1 });

        let totalCollectedPaisa = 0;

        for (const payment of payments) {
            totalCollectedPaisa += payment.amountPaisa;
        }

        if (req.query.format === "csv") {

    const csvRows = [
        "Payment Date,Customer,Invoice Number,Payment Method,Reference,Amount"
    ];

    payments.forEach((payment) => {
        csvRows.push([
            payment.receivedAt,
            `"${payment.customer?.name || ""}"`,
            payment.invoice?.invoiceNumber || "",
            payment.paymentMode || "",
            payment.reference || "",
            payment.amountPaisa / 100
        ].join(","));
    });

    const csv = csvRows.join("\n");

    res.header("Content-Type", "text/csv");
    res.attachment("payments-report.csv");

    return res.send(csv);
}

res.status(200).json({
    count: payments.length,
    totalCollectedPaisa,
    totalCollectedRupees: totalCollectedPaisa / 100,
    payments
});

    } catch (error) {
        res.status(500).json({
            message: "Error generating payments report",
            error: error.message
        });
    }
};
const getOutstandingReport = async (req, res) => {
    try {
        const invoices = await Invoice.find({
            status: "issued"
        }).sort({ issuedAt: -1 });

        const outstandingInvoices = [];

        let totalOutstandingPaisa = 0;

        for (const invoice of invoices) {

            const payments = await Payment.find({
                invoice: invoice._id
            });

            let paidAmountPaisa = 0;

            for (const payment of payments) {
                paidAmountPaisa += payment.amountPaisa;
            }

            const outstandingPaisa =
                invoice.totalAmountPaisa - paidAmountPaisa;
const today = new Date();

const ageInDays = Math.floor(
    (today - invoice.issuedAt) / (1000 * 60 * 60 * 24)
);

let ageingCategory = "";

if (ageInDays <= 30) {
    ageingCategory = "0-30 days";
}
else if (ageInDays <= 60) {
    ageingCategory = "31-60 days";
}
else if (ageInDays <= 90) {
    ageingCategory = "61-90 days";
}
else {
    ageingCategory = "90+ days";
}
            if (outstandingPaisa > 0) {
                totalOutstandingPaisa += outstandingPaisa;

                outstandingInvoices.push({
                    invoiceNumber: invoice.invoiceNumber,
                    customerName: invoice.buyer.name,
                    invoiceAmountPaisa: invoice.totalAmountPaisa,
                    paidAmountPaisa,
                    outstandingPaisa,
                    
                    outstandingRupees: outstandingPaisa / 100,
                             ageInDays,
ageingCategory,
                    issuedAt: invoice.issuedAt
           
                });
            }
        }

     if (req.query.format === "csv") {

    const csvRows = [
        "Invoice Number,Customer,Invoice Amount,Paid Amount,Outstanding Amount,Age in Days,Ageing Category,Invoice Date"
    ];

    outstandingInvoices.forEach((invoice) => {
        csvRows.push([
            invoice.invoiceNumber,
            `"${invoice.customerName}"`,
            invoice.invoiceAmountPaisa / 100,
            invoice.paidAmountPaisa / 100,
            invoice.outstandingPaisa / 100,
            invoice.ageInDays,
            invoice.ageingCategory,
            invoice.issuedAt
        ].join(","));
    });

    const csv = csvRows.join("\n");

    res.header("Content-Type", "text/csv");
    res.attachment("outstanding-report.csv");

    return res.send(csv);
}

res.status(200).json({
    count: outstandingInvoices.length,
    totalOutstandingPaisa,
    totalOutstandingRupees: totalOutstandingPaisa / 100,
    outstandingInvoices
});

    } catch (error) {
        res.status(500).json({
            message: "Error generating outstanding report",
            error: error.message
        });
    }
};
module.exports = {
    getSalesRegister,
    getGSTSummary,
    getPurchaseRegister,
    getStockSummary,
    getStockLedgerReport,
    getProductionReport,
    getPaymentsReport,
getOutstandingReport
};