/**
 * Pure domain math helpers using integer-paisa (money) and integer-milliunit (quantities)
 * to eliminate floating-point rounding drift across BOM, stock, costing, and GST calculations.
 */

export const FACTORY_STATE_CODE = '33'; // Tamil Nadu
export const DEFAULT_VARIANCE_TOLERANCE_PCT = 3.0;

export type UnitType = 'kg' | 'g' | 'litre' | 'L' | 'ml' | 'piece' | 'packet' | 'carton';

/**
 * Normalizes any supported unit & decimal quantity into canonical milli-units:
 * - kg / g -> canonical base 'kg' (1 kg = 1000 milli, 1 g = 1 milli)
 * - litre / L / ml -> canonical base 'litre' (1 L = 1000 milli, 1 ml = 1 milli)
 * - piece -> canonical base 'piece' (1 piece = 1000 milli)
 * - packet -> canonical base 'packet' (1 packet = 1000 milli)
 * - carton -> converted to 'packet' using packetsPerCarton (default 20)
 */
export function convertToCanonicalMilli(
  quantity: number,
  fromUnit: UnitType | string,
  targetCanonicalUnit: string,
  packetsPerCarton = 20
): number {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new Error(`Invalid quantity: ${quantity}`);
  }
  const u = fromUnit.trim();
  const target = targetCanonicalUnit.trim();

  if (target === 'kg') {
    if (u === 'kg') return Math.round(quantity * 1000);
    if (u === 'g') return Math.round(quantity);
    throw new Error(`Cannot convert unit "${u}" to "kg"`);
  }

  if (target === 'litre') {
    if (u === 'litre' || u === 'L' || u === 'l') return Math.round(quantity * 1000);
    if (u === 'ml') return Math.round(quantity);
    throw new Error(`Cannot convert unit "${u}" to "litre"`);
  }

  if (target === 'piece') {
    if (u === 'piece' || u === 'pcs') return Math.round(quantity * 1000);
    if (u === 'packet') return Math.round(quantity * 1000);
    if (u === 'carton') return Math.round(quantity * packetsPerCarton * 1000);
    throw new Error(`Cannot convert unit "${u}" to "piece"`);
  }

  if (target === 'packet') {
    if (u === 'packet' || u === 'piece' || u === 'pcs') return Math.round(quantity * 1000);
    if (u === 'carton') return Math.round(quantity * packetsPerCarton * 1000);
    throw new Error(`Cannot convert unit "${u}" to "packet"`);
  }

  throw new Error(`Unsupported canonical unit: ${target}`);
}

export function fromMilli(qtyMilli: number): number {
  return Math.round(qtyMilli) / 1000;
}

export function toMilli(qty: number): number {
  return Math.round(qty * 1000);
}

export function formatQtyFromMilli(qtyMilli: number, unit: string): string {
  const val = fromMilli(qtyMilli);
  const formatted = Number.isInteger(val) ? val.toString() : Number(val.toFixed(3)).toString();
  return `${formatted} ${unit}`;
}

export function toPaisa(rupees: number): number {
  if (!Number.isFinite(rupees)) throw new Error('Invalid currency amount');
  return Math.round(rupees * 100);
}

export function formatRupeesFromPaisa(paisa: number): string {
  const sign = paisa < 0 ? '-' : '';
  const abs = Math.abs(paisa);
  const rupees = abs / 100;
  return `${sign}₹${rupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export interface GstLineResult {
  taxablePaisa: number;
  cgstBps: number;
  sgstBps: number;
  igstBps: number;
  cgstPaisa: number;
  sgstPaisa: number;
  igstPaisa: number;
  totalTaxPaisa: number;
  totalPaisa: number;
  supplyType: 'INTRA_STATE' | 'INTER_STATE';
}

/**
 * Computes GST breakdown in integer paisa.
 * @param qtyPackets - integer/decimal packets (in milli-units, where 1 packet = 1000 milli)
 * @param unitPricePaisa - price per packet before tax in integer paisa
 * @param gstRateBps - GST rate in basis points (e.g., 500 = 5.00%, 1200 = 12.00%)
 * @param placeOfSupplyStateCode - 2-digit GST state code (e.g., '33' for TN, '29' for KA)
 */
export function computeGstLine(
  qtyMilli: number,
  unitPricePaisa: number,
  gstRateBps: number,
  placeOfSupplyStateCode: string,
  factoryStateCode: string = FACTORY_STATE_CODE
): GstLineResult {
  const taxablePaisa = Math.round((qtyMilli * unitPricePaisa) / 1000);
  const isIntra = placeOfSupplyStateCode === factoryStateCode;

  if (isIntra) {
    const halfBps = Math.floor(gstRateBps / 2);
    const cgstPaisa = Math.round((taxablePaisa * halfBps) / 10000);
    const sgstPaisa = Math.round((taxablePaisa * (gstRateBps - halfBps)) / 10000);
    const totalTaxPaisa = cgstPaisa + sgstPaisa;
    return {
      taxablePaisa,
      cgstBps: halfBps,
      sgstBps: gstRateBps - halfBps,
      igstBps: 0,
      cgstPaisa,
      sgstPaisa,
      igstPaisa: 0,
      totalTaxPaisa,
      totalPaisa: taxablePaisa + totalTaxPaisa,
      supplyType: 'INTRA_STATE',
    };
  }

  const igstPaisa = Math.round((taxablePaisa * gstRateBps) / 10000);
  return {
    taxablePaisa,
    cgstBps: 0,
    sgstBps: 0,
    igstBps: gstRateBps,
    cgstPaisa: 0,
    sgstPaisa: 0,
    igstPaisa,
    totalTaxPaisa: igstPaisa,
    totalPaisa: taxablePaisa + igstPaisa,
    supplyType: 'INTER_STATE',
  };
}

export interface VarianceResult {
  expectedMilli: number;
  actualMilli: number;
  diffMilli: number;
  variancePct: number;
  flagged: boolean;
}

export function computeVariance(
  expectedMilli: number,
  actualMilli: number,
  tolerancePct: number = DEFAULT_VARIANCE_TOLERANCE_PCT
): VarianceResult {
  const diffMilli = actualMilli - expectedMilli;
  if (expectedMilli === 0) {
    return {
      expectedMilli,
      actualMilli,
      diffMilli,
      variancePct: actualMilli === 0 ? 0 : 100,
      flagged: actualMilli !== 0,
    };
  }
  const variancePct = Number((((actualMilli - expectedMilli) / expectedMilli) * 100).toFixed(2));
  return {
    expectedMilli,
    actualMilli,
    diffMilli,
    variancePct,
    flagged: Math.abs(variancePct) > tolerancePct,
  };
}

export interface FifoLotInput {
  id: number;
  batchCode: string;
  remainingMilli: number;
  unitCostPaisa: number;
  expiryDate?: string | null;
}

export interface FifoAllocation {
  lotId: number;
  batchCode: string;
  consumedMilli: number;
  unitCostPaisa: number;
  costPaisa: number;
}

export interface FifoResult {
  allocations: FifoAllocation[];
  totalCostPaisa: number;
  shortfallMilli: number;
}

/**
 * Allocates required quantity across ordered stock lots (FIFO for raw/packaging, FEFO for finished goods).
 * Never mutates input objects; caller persists allocations inside a DB transaction.
 */
export function allocateFifoLots(
  lots: FifoLotInput[],
  requiredMilli: number
): FifoResult {
  let remainingToTake = requiredMilli;
  const allocations: FifoAllocation[] = [];
  let totalCostPaisa = 0;

  for (const lot of lots) {
    if (remainingToTake <= 0) break;
    if (lot.remainingMilli <= 0) continue;

    const take = Math.min(lot.remainingMilli, remainingToTake);
    const costPaisa = Math.round((take * lot.unitCostPaisa) / 1000);
    allocations.push({
      lotId: lot.id,
      batchCode: lot.batchCode,
      consumedMilli: take,
      unitCostPaisa: lot.unitCostPaisa,
      costPaisa,
    });
    totalCostPaisa += costPaisa;
    remainingToTake -= take;
  }

  return {
    allocations,
    totalCostPaisa,
    shortfallMilli: remainingToTake,
  };
}

/**
 * Indian Financial Year label (April 1 to March 31), e.g., 2026-11-29 -> '26-27'
 */
export function getIndianFinancialYear(dateInput: Date | string = new Date()): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const year = d.getFullYear();
  const month = d.getMonth(); // 0 = Jan, 3 = Apr
  const startYear = month >= 3 ? year : year - 1;
  const endYear = startYear + 1;
  return `${String(startYear).slice(-2)}-${String(endYear).slice(-2)}`;
}
