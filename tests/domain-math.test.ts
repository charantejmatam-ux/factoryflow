import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateFifoLots,
  computeGstLine,
  computeVariance,
  convertToCanonicalMilli,
  fromMilli,
  getIndianFinancialYear,
  toMilli,
  toPaisa,
} from '../server/math.ts';

test('Unit conversions across kg/g, litre/ml, and packets/cartons', () => {
  assert.equal(convertToCanonicalMilli(40, 'kg', 'kg'), 40000);
  assert.equal(convertToCanonicalMilli(500, 'g', 'kg'), 500);
  assert.equal(convertToCanonicalMilli(10.5, 'L', 'litre'), 10500);
  assert.equal(convertToCanonicalMilli(250, 'ml', 'litre'), 250);
  assert.equal(convertToCanonicalMilli(9, 'carton', 'packet', 20), 180000);
});

test('GST calculation: intra-state TN (CGST + SGST) vs inter-state KA (IGST)', () => {
  // Benchmark Step 4-5: Retailer A (Tamil Nadu '33'), 150 packets @ ₹50, GST 5%
  const tnGst = computeGstLine(toMilli(150), toPaisa(50), 500, '33', '33');
  assert.equal(tnGst.supplyType, 'INTRA_STATE');
  assert.equal(tnGst.taxablePaisa, 750000); // ₹7,500.00
  assert.equal(tnGst.cgstPaisa, 18750); // ₹187.50
  assert.equal(tnGst.sgstPaisa, 18750); // ₹187.50
  assert.equal(tnGst.igstPaisa, 0);
  assert.equal(tnGst.totalPaisa, 787500); // ₹7,875.00

  // Benchmark Step 6: Distributor B (Karnataka '29'), 120 packets @ ₹50, GST 5%
  const kaGst = computeGstLine(toMilli(120), toPaisa(50), 500, '29', '33');
  assert.equal(kaGst.supplyType, 'INTER_STATE');
  assert.equal(kaGst.taxablePaisa, 600000); // ₹6,000.00
  assert.equal(kaGst.cgstPaisa, 0);
  assert.equal(kaGst.sgstPaisa, 0);
  assert.equal(kaGst.igstPaisa, 30000); // ₹300.00
  assert.equal(kaGst.totalPaisa, 630000); // ₹6,300.00
});

test('BOM variance and 3% tolerance flagging', () => {
  // Yield: 188 actual vs 200 expected => -6%, flagged
  const yieldVar = computeVariance(toMilli(200), toMilli(188), 3.0);
  assert.equal(yieldVar.variancePct, -6);
  assert.equal(yieldVar.flagged, true);

  // Oil: 10.5 L actual vs 10 L planned => +5%, flagged
  const oilVar = computeVariance(toMilli(10), toMilli(10.5), 3.0);
  assert.equal(oilVar.variancePct, 5);
  assert.equal(oilVar.flagged, true);

  // Pouches: 194 total (188 good + 6 damaged) vs 200 planned => -3%, within 3% tolerance
  const pouchVar = computeVariance(toMilli(200), toMilli(194), 3.0);
  assert.equal(pouchVar.variancePct, -3);
  assert.equal(pouchVar.flagged, false);
});

test('FIFO batch allocation and Section 5 cost-per-packet verification', () => {
  // Flour: 100 kg opening @ ₹42 + 60 kg purchase @ ₹45; issue 40 kg => consumes from opening lot @ ₹42
  const flourFifo = allocateFifoLots(
    [
      { id: 1, batchCode: 'OP-FLOUR-01', remainingMilli: toMilli(100), unitCostPaisa: toPaisa(42) },
      { id: 2, batchCode: 'PO-FLOUR-01', remainingMilli: toMilli(60), unitCostPaisa: toPaisa(45) },
    ],
    toMilli(40)
  );
  assert.equal(flourFifo.shortfallMilli, 0);
  assert.equal(flourFifo.totalCostPaisa, 168000); // ₹1,680.00

  const oilCost = allocateFifoLots(
    [{ id: 3, batchCode: 'OP-OIL-01', remainingMilli: toMilli(30), unitCostPaisa: toPaisa(140) }],
    toMilli(10.5)
  ).totalCostPaisa;
  assert.equal(oilCost, 147000); // ₹1,470.00

  const spiceCost = allocateFifoLots(
    [{ id: 4, batchCode: 'OP-SPICE-01', remainingMilli: toMilli(5), unitCostPaisa: toPaisa(200) }],
    toMilli(1.2)
  ).totalCostPaisa;
  assert.equal(spiceCost, 24000); // ₹240.00

  const pouchCost = allocateFifoLots(
    [{ id: 5, batchCode: 'OP-POUCH-01', remainingMilli: toMilli(500), unitCostPaisa: toPaisa(2.5) }],
    toMilli(188 + 6)
  ).totalCostPaisa;
  assert.equal(pouchCost, 48500); // ₹485.00

  const cartonCost = allocateFifoLots(
    [{ id: 6, batchCode: 'OP-CARTON-01', remainingMilli: toMilli(30), unitCostPaisa: toPaisa(15) }],
    toMilli(9)
  ).totalCostPaisa;
  assert.equal(cartonCost, 13500); // ₹135.00

  const materialTotal = flourFifo.totalCostPaisa + oilCost + spiceCost + pouchCost + cartonCost;
  assert.equal(materialTotal, 401000); // ₹4,010.00

  const overheadTotal = toPaisa(1200) + toPaisa(600); // ₹1,800.00
  const grandTotal = materialTotal + overheadTotal; // ₹5,810.00
  const costPerPacketPaisa = Math.round(grandTotal / 188);
  assert.equal(costPerPacketPaisa, 3090); // ₹30.90 per packet
  assert.equal(fromMilli(toMilli(50) + toMilli(188) - toMilli(150)), 88);
});

test('Indian financial year helper', () => {
  assert.equal(getIndianFinancialYear('2026-11-29'), '26-27');
  assert.equal(getIndianFinancialYear('2027-02-15'), '26-27');
  assert.equal(getIndianFinancialYear('2027-04-01'), '27-28');
});
