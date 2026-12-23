const mongoose = require("mongoose");

const productionRunSchema = new mongoose.Schema(
    {
        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Product",
            required: true
        },

        bom: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "BOM",
            required: true
        },

        bomVersion: {
            type: Number,
            required: true
        },

        // Snapshot of the recipe used for this production
        plannedMaterials: [
            {
                rawMaterial: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "RawMaterial",
                    required: true
                },
                materialName: {
                    type: String,
                    required: true
                },
                quantity: {
                    type: Number,
                    required: true,
                    min: 0
                },
                unit: {
                    type: String,
                    required: true
                }
            }
        ],

        // Actual materials consumed through FIFO
        actualMaterials: [
            {
                rawMaterial: {
                    type: mongoose.Schema.Types.ObjectId,
                    ref: "RawMaterial",
                    required: true
                },
                materialName: {
                    type: String,
                    required: true
                },
                quantity: {
                    type: Number,
                    required: true,
                    min: 0
                },
                unit: {
                    type: String,
                    required: true
                },
                totalCostPaisa: {
                    type: Number,
                    required: true,
                    min: 0,
                    validate: Number.isSafeInteger
                },
                wastedQuantity: {
    type: Number,
    default: 0,
    min: 0
},
                lotAllocations: [
                    {
                        stockLot: {
                            type: mongoose.Schema.Types.ObjectId,
                            ref: "StockLot",
                            required: true
                        },
                        quantity: {
                            type: Number,
                            required: true,
                            min: 0
                        },
                        ratePerUnitPaisa: {
                            type: Number,
                            required: true,
                            min: 0,
                            validate: Number.isSafeInteger
                        },
                        costPaisa: {
                            type: Number,
                            required: true,
                            min: 0,
                            validate: Number.isSafeInteger
                        }
                    }
                ]
            }
        ],
packagingUsage: [
    {
        rawMaterial: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "RawMaterial",
            required: true
        },
        materialName: {
            type: String,
            required: true
        },
        plannedQuantity: {
            type: Number,
            required: true,
            min: 0
        },
        quantity: {
            type: Number,
            required: true,
            min: 0
        },
        damagedQuantity: {
            type: Number,
            default: 0,
            min: 0
        },
        unit: {
            type: String,
            required: true
        },
        totalCostPaisa: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        },lotAllocations: [
    {
        stockLot: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StockLot",
            required: true
        },
        quantity: {
            type: Number,
            required: true,
            min: 0
        },
        ratePerUnitPaisa: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        },
        costPaisa: {
            type: Number,
            required: true,
            min: 0,
            validate: Number.isSafeInteger
        }
    }
]
    }
],

consumptionVariances: [
    {
        rawMaterial: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "RawMaterial",
            required: true
        },
        materialName: {
            type: String,
            required: true
        },
        plannedQuantity: {
            type: Number,
            required: true
        },
        actualQuantity: {
            type: Number,
            required: true
        },
        unit: {
            type: String,
            required: true
        },
        variancePercentage: {
            type: Number,
            required: true
        },
        isFlagged: {
            type: Boolean,
            default: false
        }
    }
],
        expectedOutput: {
            type: Number,
            required: true,
            min: 0
        },

        actualGoodOutput: {
            type: Number,
            required: true,
            min: 0
        },
yieldVariancePercentage: {
    type: Number,
    required: true
},

yieldVarianceFlagged: {
    type: Boolean,
    default: false
},
       labourCostPaisa: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isSafeInteger
},

powerGasCostPaisa: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isSafeInteger
},

totalMaterialCostPaisa: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isSafeInteger
},

totalProductionCostPaisa: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isSafeInteger
},

costPerPacketPaisa: {
    type: Number,
    default: 0,
    min: 0,
    validate: Number.isSafeInteger
},

        productionDate: {
            type: Date,
            default: Date.now
        },

        supervisor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

      status: {
    type: String,
    enum: ["completed"],
    default: "completed"
}
    },
    

    { timestamps: true }

);

const ProductionRun = mongoose.model("ProductionRun", productionRunSchema);

module.exports = ProductionRun;