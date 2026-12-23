

const InvoiceCounter = require("../models/InvoiceCounter");

const generateInvoiceNumber = async (session, date = new Date()) => {

    const month = date.getMonth(); // January = 0, April = 3
    const year = date.getFullYear();

    let startYear;

    if (month >= 3) {
        startYear = year;
    } else {
        startYear = year - 1;
    }

    const endYear = (startYear + 1) % 100;

    const financialYear =
        `${startYear}-${String(endYear).padStart(2, "0")}`;

    const counter = await InvoiceCounter.findOneAndUpdate(
        { financialYear },
        { $inc: { sequence: 1 } },
        {
            new: true,
            upsert: true,
            setDefaultsOnInsert: true,
            session
        }
    );

    const invoiceNumber =
        `FF/${financialYear}/${String(counter.sequence).padStart(3, "0")}`;

    return {
        invoiceNumber,
        financialYear
    };
};

module.exports = generateInvoiceNumber;
