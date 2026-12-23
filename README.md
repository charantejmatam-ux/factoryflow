# FactoryFlow – Order-to-Audit Management System

## 1. Project Overview

FactoryFlow is a web-based order-to-audit management system designed for small-scale food manufacturers.

The system connects sales, inventory, production, costing, invoicing, payments, and reporting in one platform.

The main goal is to reduce manual data entry, maintain accurate stock records, track production wastage, and simplify monthly accounting and auditing.

## 2. Technology Stack

### Backend
- Node.js
- Express.js
- MongoDB
- Mongoose
- JWT Authentication
- PDFKit

### Frontend
- React.js
- Vite
- Bootstrap
- Axios
- React Router

## 3. Features Implemented

### Authentication and User Management
- JWT-based authentication.
- Role-based access control.
- Protected API routes.

### Sales and Order Management
- Customer and product management.
- Order creation and approval.
- Stock availability verification.
- GST invoice generation.
- Dispatch management.
- Payment recording against invoices.

### Production Management
- Bill of Materials (BOM) management.
- Production run recording.
- Planned versus actual material consumption.
- Production yield calculation.
- Wastage tracking.
- Variance identification.

### Inventory Management
- Raw material inventory.
- Packaging material inventory.
- Finished goods inventory.
- Stock ledger with transaction history.
- Stock updates through purchases, production, and dispatch.

### Costing
- FIFO-based raw material valuation.
- Material cost calculation.
- Labour and power/gas overhead recording.
- Production cost calculation.
- Cost per packet calculation.

### Reports and Exports

The following reports are implemented:

1. Sales Register
2. GST Summary
3. Purchase Register
4. Stock Summary
5. Stock Ledger
6. Production Report
7. Payments Report
8. Outstanding Report

All eight reports support CSV export.

The reports include date filtering where implemented.

## 4. Benchmark Scenario Results

The system was tested using the benchmark scenario provided in the internship problem statement.

### Production

| Metric | Result |
|---|---:|
| Product | Murukku 200 g |
| Expected Output | 200 packets |
| Actual Good Output | 188 packets |
| Yield Variance | -6% |
| Oil Consumption | 10.5 litres |
| Oil Variance | +5% |
| Labour Cost | ₹1,200 |
| Power/Gas Cost | ₹600 |
| Total Production Cost | ₹5,870 |
| Cost Per Packet | ₹31.22 |

### Sales and Invoicing

| Metric | Result |
|---|---:|
| Customer | Retailer A |
| Quantity | 150 packets |
| Taxable Value | ₹7,500 |
| CGST | ₹187.50 |
| SGST | ₹187.50 |
| Invoice Total | ₹7,875 |
| Payment Received | ₹4,000 |
| Outstanding Amount | ₹3,875 |

### Inventory

| Item | Closing Stock |
|---|---:|
| Flour | 150 kg |
| Cooking Oil | 19.5 litres |
| Salt and Spice Mix | 3.8 kg |
| 200 g Pouches | 306 pieces |
| Cartons | 21 pieces |
| Finished Murukku | 88 packets |

**Note:** The flour balance is 150 kg because the database contains additional test purchases beyond the mandatory benchmark purchase. The benchmark-only calculation would give 120 kg.

Distributor B's order for 120 packets was rejected because only 88 packets were available, resulting in a shortage of 32 packets.

## 5. Costing Method

FactoryFlow uses FIFO (First In, First Out) for raw material valuation.

Materials are valued using their purchase rates and available stock lots.

Production cost includes:
- Raw material and packaging costs.
- Labour expenses.
- Power and gas expenses.

Cost per packet is calculated using:

`Cost Per Packet = Total Production Cost / Actual Good Output`

For the benchmark production run:

`₹5,870 / 188 = ₹31.22 (approximately)`

## 6. Database Design

The application uses MongoDB with Mongoose models.

Major models include:

- User
- Product
- Customer
- Order
- RawMaterial
- StockLedger
- StockLot
- Purchase
- BOM
- ProductionRun
- Company
- Invoice
- InvoiceCounter
- Dispatch
- Payment

Stock movements are recorded in the StockLedger with references to their source transactions.

## 7. Installation and Setup

### Prerequisites

- Node.js
- npm
- MongoDB database (local MongoDB or MongoDB Atlas)
- Git

### Clone the Repository

```bash
git clone https://github.com/charantejmatam-ux/factoryflow.git

cd factoryflow
```

### Backend Setup

```bash
cd backend
npm install
npm run dev


```

Create a `.env` file inside the backend directory:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key
```

Start the backend using the development script configured in `backend/package.json`.

```bash
npm run dev
```

### Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Start the frontend using the development script configured in `frontend/package.json`.

```bash
npm run dev
```

## 8. Assumptions and Known Limitations

- The application uses dummy company and customer information for demonstration.
- GST calculations use the 5% benchmark rate.
- The company is assumed to be located in Tamil Nadu for the benchmark.
- FIFO is used for raw material valuation.
- The system is a prototype and is not connected to government GST filing or e-invoicing services.
- Offline order capture and synchronization are not included unless implemented separately.
- Production and inventory figures are based on recorded transactions.

## 9. Future Improvements

- Complete and improve the role-specific frontend.
- Add automated tests for stock and GST calculations.
- Improve audit logging for important changes.
- Add PDF exports for reports.
- Add low-stock alerts and production planning.
- Add offline order capture and synchronization.
- Improve deployment and production configuration.

## 10. Author

**Charan Tej Matam**

B.Tech – Computer Science and Engineering

GitHub: https://github.com/charantejmatam-ux