# FactoryFlow – Design Note

## 1. System Architecture

FactoryFlow follows a MERN-based architecture.

- **Frontend:** React.js, Vite, Bootstrap and Axios.
- **Backend:** Node.js and Express.js.
- **Database:** MongoDB with Mongoose.
- **Authentication:** JWT-based authentication with role-based access control.
- **Invoice Generation:** PDFKit.

The frontend communicates with the backend through REST APIs. The backend validates requests, performs business calculations and stores transaction records in MongoDB.

## 2. Database Design

The database is organized around the following major entities:

| Entity | Purpose |
|---|---|
| User | Stores user accounts and roles |
| Product | Stores finished product details |
| Customer | Stores retailer and distributor details |
| Order | Stores customer orders and approval status |
| RawMaterial | Stores raw material and packaging details |
| BOM | Defines standard material requirements per production batch |
| Purchase | Records raw material purchases |
| StockLot | Maintains material purchase lots for FIFO costing |
| StockLedger | Records every inventory movement |
| ProductionRun | Stores production output, consumption and costing |
| Invoice | Stores GST invoice details |
| InvoiceCounter | Maintains invoice numbering |
| Dispatch | Records finished goods dispatched |
| Payment | Records payments received against invoices |
| Company | Stores manufacturer details |

### Important Relationships

- A customer can place multiple orders.
- An order can generate an invoice.
- An invoice can have payment records.
- An invoice can have dispatch records.
- A product can have a BOM.
- A production run references a product and BOM.
- Purchases create stock receipts and stock lots.
- Production runs create raw material issues and finished goods receipts.
- Dispatch creates finished goods stock reductions.
- StockLedger records movements with references to their source documents.

## 3. Inventory and Stock Calculation

FactoryFlow maintains stock movements through a StockLedger instead of relying only on manually updated stock values.

The general stock calculation is:

**Closing Stock = Opening Stock + Receipts − Issues ± Adjustments**

Stock movements include:

- Opening stock
- Purchases
- Production issues
- Production output
- Dispatch
- Adjustments
- Returns

Each ledger entry stores the item, item model, transaction type, quantity change, unit, source information and user who created the movement.

This provides traceability between inventory movements and their source transactions.

## 4. BOM and Production Calculation

A Bill of Materials defines the standard quantity of raw materials and packaging required for a production batch.

For the benchmark Murukku 200 g product:

| Material | Planned Quantity |
|---|---:|
| Flour | 40 kg |
| Cooking Oil | 10 litres |
| Salt and Spice Mix | 1.2 kg |
| 200 g Pouch | 200 pieces |
| Carton | 10 pieces |
| Expected Output | 200 packets |

During a production run, actual consumption and actual good output are recorded.

The system compares planned and actual consumption to identify variations.

**Consumption Variance %**

`((Actual Quantity - Planned Quantity) / Planned Quantity) × 100`

**Yield Variance %**

`((Actual Good Output - Expected Output) / Expected Output) × 100`

For the benchmark:

- Expected output = 200 packets.
- Actual good output = 188 packets.
- Yield variance = -6%.
- Oil consumption = 10.5 litres instead of 10 litres.
- Oil consumption variance = +5%.

Both variations are flagged because they exceed the 3% tolerance used in the benchmark.

## 5. Costing Method

FactoryFlow uses FIFO (First In, First Out) for raw material valuation.

Under FIFO, the oldest available stock lots are consumed first when calculating material costs.

Production cost includes:

1. Raw material and packaging cost.
2. Labour cost.
3. Power and gas expenses.

**Total Production Cost = Material Cost + Labour Cost + Power/Gas Cost**

**Cost Per Packet = Total Production Cost / Actual Good Output**

Benchmark calculation:

| Cost Component | Amount |
|---|---:|
| Material Cost | ₹4,070 |
| Labour Cost | ₹1,200 |
| Power/Gas Cost | ₹600 |
| Total Production Cost | ₹5,870 |

Cost per packet:

`₹5,870 / 188 = ₹31.22 approximately`

Labour and power/gas expenses are recorded against the production run and included in its total production cost.

## 6. Sales, Invoicing and Receivables

The sales workflow follows:

**Order → Verification → Approval → GST Invoice → Dispatch → Payment**

Before approval, the system checks finished goods availability.

For the benchmark:

- Retailer A orders 150 packets.
- Taxable value = ₹7,500.
- CGST = ₹187.50.
- SGST = ₹187.50.
- Invoice total = ₹7,875.
- Payment received = ₹4,000.
- Outstanding amount = ₹3,875.

Distributor B's order for 120 packets is rejected because only 88 packets are available, resulting in a shortage of 32 packets.

## 7. Reports and Auditability

FactoryFlow provides eight reports:

- Sales Register
- GST Summary
- Purchase Register
- Stock Summary
- Stock Ledger
- Production Report
- Payments Report
- Outstanding Report

All eight reports support CSV export. Date filters are available where implemented.

The StockLedger provides transaction-level inventory traceability, while the reports help review production, inventory, sales, collections and outstanding balances.