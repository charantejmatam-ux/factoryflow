
const calculateGST = ({
    taxableValuePaisa,
    gstRate,
    sellerStateCode,
    buyerStateCode
}) => {

    if (!Number.isSafeInteger(taxableValuePaisa) ||
        taxableValuePaisa < 0) {
        throw new Error("Invalid taxable value");
    }

    if (!Number.isFinite(gstRate) || gstRate < 0) {
        throw new Error("Invalid GST rate");
    }

    const totalGSTPaisa = Math.round(
        taxableValuePaisa * gstRate / 100
    );

    let cgstPaisa = 0;
    let sgstPaisa = 0;
    let igstPaisa = 0;

    if (sellerStateCode === buyerStateCode) {
        cgstPaisa = Math.floor(totalGSTPaisa / 2);
        sgstPaisa = totalGSTPaisa - cgstPaisa;
    } else {
        igstPaisa = totalGSTPaisa;
    }

    const totalAmountPaisa =
        taxableValuePaisa + totalGSTPaisa;

    return {
        taxableValuePaisa,
        cgstPaisa,
        sgstPaisa,
        igstPaisa,
        totalGSTPaisa,
        totalAmountPaisa
    };
};

module.exports = calculateGST;
