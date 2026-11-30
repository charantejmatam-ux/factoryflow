# Kaveri Crunch ERP — Order-to-Audit Manufacturing System

An end-to-end Order-to-Audit prototype for a small packaged South Indian snacks factory in Tiruchirappalli, Tamil Nadu, linking mobile field sales orders, GST billing, recipe-based (BOM) production with planned-vs-actual variance, FIFO/FEFO ledger-backed inventory, costing, and monthly auditor exports.

## 1. Tech Stack & Rationale

- **Frontend**: React 19 + TypeScript + Tailwind CSS v4 (responsive mobile-first layout with dark mode support) + `jsPDF` for GST tax invoices and auditor PDF reports.
- **Backend & Database**: Node.js 22 + Express + built-in SQLite (`node:sqlite` with WAL mode and foreign keys). SQLite provides ACID transactions (`BEGIN IMMEDIATE`) in a single self-contained deployment with zero external database setup.
- **Precision Arithmetic**: All monetary values are stored and calculated in **integer paisa** (`₹1 = 100 paisa`), and all inventory quantities are normalized to **integer milli-units** (`1 kg = 1,000 g`, `1 L = 1,000 ml`, `1 piece/packet = 1,000 milli`) so figures never drift through floating-point rounding.

## 2. Setup & Run Commands

```bash
npm install
npm run dev     # Starts Express API + Vite frontend on http://localhost:3000
npm test        # Runs unit tests for unit conversions, GST, FIFO costing & variance
npm run lint    # TypeScript check
npm run build   # Production build
```

### Accounts & Registration
- **Pre-provisioned Leadership Logins** (no registration needed):
  - **Factory Owner**: Username `owner` / Password `Owner@123` (or `OWNER_INIT_PASSWORD` env var) — full access to all modules.
  - **Factory Admin**: Username `admin` / Password `Admin@123` (or `ADMIN_INIT_PASSWORD` env var) — order verification, GST billing, production, inventory, reports, and masters.
- **Staff Registration & Setup**: All general staff users (`salesman`, `production`, `auditor`) start empty—they can self-register via the **Register** tab with their role selected, or be added inside **Masters → Factory & Team Users** by Owner/Admin. Operational masters also start clean so you can add items, BOMs, suppliers, and customers from scratch.
- **Optional Evaluator Sample Data**: Under **Masters → Section 5 Benchmark**, an Owner or Admin can load the Section 5 benchmark master dataset at any time without removing registered user accounts.

## 3. Feature Coverage (Section 6 Tiers)

- **Must Have**: Role-based login & server-side RBAC; Product/Customer/Raw/BOM masters; mobile-first order entry; admin verification with live stock coverage checks; GST tax invoice PDF (FY-numbered, CGST+SGST vs IGST); automatic raw deduction & FG addition on production runs; planned-vs-actual consumption & yield variance; reconciled stock summary & traceable stock ledger; Excel/CSV & PDF exports.
- **Should Have**: Supplier & purchase register; customer payments, outstanding & ageing buckets; FIFO material + direct run overhead cost per packet; GSTR-1/GSTR-3B outward supply summary; >3% variance alerts; Owner summary dashboard.
- **Stretch Goals Implemented**: Offline order capture with idempotent sync; batch & expiry tracking with FIFO (raw) and FEFO (finished goods) dispatch; reorder-level low-stock alerts; pending-order batch planner; salesman GPS route check-in log; Tally-compatible XML voucher export; Tamil (`தமிழ்`) floor UI toggle; one-click "Add Pack Size (500 g)" sharing base BOM.

## 4. Section 5 Benchmark Results & Valuation Explanation

Running Steps 1–9 sequentially from the seeded opening master data produces:

| Check | Expected | System Output |
| --- | --- | --- |
| Flour closing balance | `120 kg` (`100 + 60 - 40`) | `120 kg` |
| Cooking oil closing balance | `19.5 L` | `19.5 L` |
| 200 g pouches closing balance | `306` (`188 used + 6 damaged`) | `306 pcs` |
| Finished goods after run | `238 packets` (`50 + 188`) | `238 packets` |
| Finished goods after Retailer A dispatch | `88 packets` | `88 packets` |
| Yield variance | `188 vs 200`, `-6%`, flagged | `-6.00%`, flagged (`>3%`) |
| Oil consumption variance | `+5%`, flagged | `+5.00%`, flagged (`>3%`) |
| Retailer A invoice | `₹7,500 + ₹187.50 CGST + ₹187.50 SGST = ₹7,875` | `₹7,875.00` (`KCF/26-27/0001`) |
| Retailer A outstanding | `₹3,875` (after `₹4,000` payment) | `₹3,875.00` |
| Distributor B order | Shortage of `32 packets` flagged; IGST applies | Shortage `32 packets` blocked/flagged; `5% IGST` shown |
| **Cost per packet** | Method & rule stated | **₹30.90 / packet** (FIFO + Direct Run Overhead) |

### Cost per Packet Calculation Breakdown
- **Valuation Method**: **FIFO (First-In, First-Out)** — 40 kg flour issued comes from the opening batch @ ₹42/kg (`₹1,680.00`), leaving 60 kg @ ₹42/kg and 60 kg @ ₹45/kg in stock.
- **Raw & Packaging Cost**: Flour `₹1,680` + Oil (`10.5 L × ₹140`) `₹1,470` + Spice (`1.2 kg × ₹200`) `₹240` + Pouches (`194 pcs × ₹2.50`) `₹485` + Cartons (`9 pcs × ₹15`) `₹135` = **`₹4,010.00`**.
- **Overhead Rule**: Direct Run Assignment — Labour (`₹1,200`) + Gas/Power (`₹600`) = **`₹1,800.00`** allocated directly to the 188 good packets produced in the run.
- **Total Cost / Packet**: `(₹4,010 + ₹1,800) / 188 = ₹5,810 / 188 = ₹30.90 / packet` (Selling price ₹50.00 -> **₹19.10 margin / 38.2%**).

## 5. Assumptions & Notes
1. Factory state is Tamil Nadu (`33`); GST on packaged Murukku is 5% (2.5% CGST + 2.5% SGST intra-state, 5% IGST inter-state).
2. Damaged pouches (`6 pcs`) are recorded explicitly as `PROD_WASTAGE` in `stock_ledger` and included in run material cost so wastage is never invisible.
3. Posted invoices cannot be deleted; cancellations generate a sequential Credit Note (`CN/26-27/XXXX`) and reverse dispatched stock if applicable.
