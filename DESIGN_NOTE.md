# Design Note: Kaveri Crunch Order-to-Audit Architecture

## 1. Data Model & Entity Relationships

All operational state resides in a normalized SQLite database (`server/db.ts`) enforced with `PRAGMA foreign_keys = ON` and serialized write transactions (`BEGIN IMMEDIATE`).

```
[users] 1──* [orders] *──1 [customers]
   │             │
   │             1──* [order_lines] *──1 [items] 1──* [boms] 1──* [bom_lines]
   │             │                          │
   │             1──0..1 [invoices]         1──* [stock_batches] 1──* [stock_ledger]
   │                       │                                              ▲
   │                       1──* [payments]                                │
   │                                                                      │
   └──* [production_runs] 1──* [production_run_consumptions] ─────────────┘
   └──* [purchases] 1──* [purchase_lines] ────────────────────────────────┘
   └──* [audit_logs]
```

### Core Design Invariants
1. **Single-Source Stock Truth**: Stock balances are never overwritten directly. Every purchase, production issue, production wastage, finished output, dispatch, credit-note return, and manual adjustment appends an immutable signed row (`qty_delta_milli`) to `stock_ledger` with a running balance and `source_doc_type / source_doc_id / source_doc_number`.
2. **Batch Traceability**: `stock_batches` tracks `initial_qty_milli`, `remaining_qty_milli`, `unit_cost_paisa`, `received_at`, and `expiry_date`. Raw/packaging issues consume lots in **FIFO** order (`received_at ASC`); finished-goods dispatches consume lots in **FEFO** order (`expiry_date ASC`).
3. **Integer-Scaled Precision**: Money uses integer **paisa** (`toPaisa`) and quantities use integer **milli-units** (`1 kg = 1000`, `1 L = 1000`, `1 piece = 1000`), eliminating binary floating-point drift.

## 2. BOM Consumption, Unit Conversion & Variance Logic

1. **Unit Normalization (`convertToCanonicalMilli`)**: Inputs in `g`, `kg`, `ml`, `litre`, `piece`, `packet`, or `carton` (`carton × packets_per_carton`) convert deterministically to the item's canonical milli-unit before stock checks or ledger writes.
2. **Planned vs Actual Comparison**:
   - `planned_qty_milli = bom_line.qty_per_batch_milli × batch_multiplier`
   - `total_consumed_milli = actual_issued_milli + wastage_milli`
   - `variance_pct = ((actual - planned) / planned) × 100`
   - Any material consumption or packet yield deviation with `|variance_pct| > 3.0%` is flagged in `production_runs` / `production_run_consumptions` and surfaced on the Owner Dashboard and Monthly Production Report.
3. **Pack Size Sharing (`POST /api/boms/add-pack-size`)**: Adding a second pack size (e.g., 500 g) scales `expected_yield_packets` by weight ratio (`200 / 500`) and links the existing raw material lines while attaching the 500 g pouch SKU.

## 3. Sales-to-Invoice & GST Determination

- **Stock Check Gate**: Both order verification (`PATCH /api/orders/:id/verify`) and invoice creation (`POST /api/invoices/from-order/:orderId`) check `SUM(stock_ledger.qty_delta_milli)` against requested quantities. Shortages (e.g., Distributor B ordering 120 packets when 88 are available) return `409 Conflict` with per-SKU shortage details.
- **GST Place of Supply**: Comparing `customer.state_code` against `factory.state_code` (`33`, Tamil Nadu) splits `gst_rate_bps` into equal `CGST + SGST` (intra-state) or `IGST` (inter-state), numbered sequentially per Indian financial year (`KCF/26-27/0001`).

## 4. Costing & Valuation Justification

- **FIFO Valuation**: Food inputs experience regular price fluctuations (flour ₹42 opening vs ₹45 new purchase). FIFO matches physical first-in storage rotation and preserves exact batch cost without recalculating historical issues.
- **Direct Run Overhead Allocation**: Assigning labour (`₹1,200`) and gas/power (`₹600`) directly per production run and dividing `(FIFO Material Cost + Labour + Gas/Power) / Actual Good Packets` gives immediate per-batch visibility into how yield loss (`188` vs `200` packets) increases unit cost per packet (`₹30.90/pkt`).
