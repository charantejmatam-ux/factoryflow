
const StockLedger = require("../models/StockLedger");

// Get stock ledger entries
const getStockLedger = async (req, res) => {
    try {
        const ledger = await StockLedger.find()
            .populate("item")
            .populate("createdBy", "name email")
            .sort({ createdAt: -1 });

        res.status(200).json(ledger);

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

// Get current stock balance for each item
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
                    unit: { $first: "$unit" }
                }
            },
            {
                $project: {
                    _id: 0,
                    item: "$_id.item",
                    itemModel: "$_id.itemModel",
                    currentStock: 1,
                    unit: 1
                }
            }
        ]);

        res.status(200).json(summary);

    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = {
    getStockLedger,
    getStockSummary
};
