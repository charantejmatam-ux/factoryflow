import { useEffect, useState } from "react";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import API from "../services/api";

const reportOptions = [
    { id: "sales", name: "Sales register", endpoint: "/reports/sales", rowsKey: "invoices" },
    { id: "gst-summary", name: "GST summary", endpoint: "/reports/gst-summary", rowsKey: "summary" },
    { id: "purchases", name: "Purchase register", endpoint: "/reports/purchases", rowsKey: "purchases" },
    { id: "stock-summary", name: "Stock summary", endpoint: "/reports/stock-summary", rowsKey: "stock" },
    { id: "stock-ledger", name: "Stock ledger", endpoint: "/reports/stock-ledger", rowsKey: "movements" },
    { id: "production", name: "Production report", endpoint: "/reports/production", rowsKey: "productionRuns" },
    { id: "payments", name: "Payments report", endpoint: "/reports/payments", rowsKey: "payments" },
    { id: "outstanding", name: "Outstanding report", endpoint: "/reports/outstanding", rowsKey: "outstandingInvoices" }
];

const money = (value) => `₹${(Number(value || 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
const dateText = (value) => value ? new Date(value).toLocaleDateString() : "—";

function columnsFor(id) {
    const definitions = {
        sales: [["Invoice", (r) => r.invoiceNumber], ["Date", (r) => dateText(r.issuedAt)], ["Customer", (r) => r.buyer?.name], ["Taxable", (r) => money(r.totalTaxableValuePaisa ?? (r.items || []).reduce((sum, item) => sum + (item.taxableValuePaisa || 0), 0))], ["Total", (r) => money(r.totalAmountPaisa)]],
        "gst-summary": [["Invoices", (r) => r.totalInvoices], ["Taxable", (r) => money(r.taxableValuePaisa)], ["CGST", (r) => money(r.cgstPaisa)], ["SGST", (r) => money(r.sgstPaisa)], ["IGST", (r) => money(r.igstPaisa)], ["Total", (r) => money(r.totalAmountPaisa)]],
        purchases: [["Date", (r) => dateText(r.purchaseDate || r.createdAt)], ["Material", (r) => r.rawMaterial?.name], ["Supplier", (r) => r.supplier], ["Quantity", (r) => `${r.quantity} ${r.unit}`], ["Total", (r) => money(r.totalAmountPaisa)]],
        "stock-summary": [["Item", (r) => r.itemName], ["Type", (r) => r.itemModel], ["Current stock", (r) => `${r.currentStock} ${r.unit}`]],
        "stock-ledger": [["Date", (r) => dateText(r.createdAt)], ["Item", (r) => r.item?.name || "—"], ["Movement", (r) => r.transactionType], ["Quantity change", (r) => `${r.quantityChange} ${r.unit}`], ["Source", (r) => r.sourceType], ["Notes", (r) => r.notes || "—"]],
        production: [["Date", (r) => dateText(r.productionDate)], ["Product", (r) => r.product?.name], ["Expected", (r) => r.expectedOutput], ["Good output", (r) => r.actualGoodOutput], ["Yield variance", (r) => `${r.yieldVariancePercentage ?? 0}%`], ["Cost", (r) => money(r.totalProductionCostPaisa)]],
        payments: [["Date", (r) => dateText(r.receivedAt)], ["Customer", (r) => r.customer?.name], ["Invoice", (r) => r.invoice?.invoiceNumber], ["Method", (r) => r.paymentMode], ["Amount", (r) => money(r.amountPaisa)]],
        outstanding: [["Invoice", (r) => r.invoiceNumber], ["Customer", (r) => r.customerName], ["Date", (r) => dateText(r.issuedAt)], ["Invoice amount", (r) => money(r.invoiceAmountPaisa)], ["Paid", (r) => money(r.paidAmountPaisa)], ["Outstanding", (r) => money(r.outstandingPaisa)], ["Age", (r) => `${r.ageingCategory} (${r.ageInDays} days)`]]
    };
    return definitions[id] || [];
}

function Reports() {
    const [reportId, setReportId] = useState("sales");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const selected = reportOptions.find((item) => item.id === reportId);

    const load = async () => {
        setLoading(true); setError("");
        try {
            const response = await API.get(selected.endpoint, { params: { startDate: startDate || undefined, endDate: endDate || undefined } });
            setData(response.data);
        } catch (err) { setError(err.response?.data?.message || "Could not load this report."); setData(null); }
        finally { setLoading(false); }
    };
    useEffect(() => { load(); }, [reportId]);

    const exportCsv = async () => {
        setError("");
        try {
            const response = await API.get(selected.endpoint, { params: { startDate: startDate || undefined, endDate: endDate || undefined, format: "csv" }, responseType: "blob" });
            const url = URL.createObjectURL(response.data);
            const link = document.createElement("a");
            link.href = url; link.download = `${reportId}.csv`; link.click(); URL.revokeObjectURL(url);
        } catch (err) { setError(err.response?.data?.message || "Could not export report."); }
    };

    const rows = selected.rowsKey === "summary" ? (data?.summary ? [data.summary] : []) : (data?.[selected.rowsKey] || []);
    const columns = columnsFor(reportId);
    const count = data?.count ?? (selected.rowsKey === "summary" ? data?.summary?.totalInvoices : rows.length) ?? 0;

    return <div className="d-flex min-vh-100">
        <Sidebar />
        <main className="flex-grow-1 bg-light" style={{ minWidth: 0 }}>
            <Navbar />
            <div className="container-fluid p-4">
                <h2 className="fw-bold mb-1">Reports</h2>
                <p className="text-muted mb-4">Review sales, inventory, production and finance activity. Export any report as CSV.</p>
                {error && <div className="alert alert-danger">{error}</div>}
                <div className="card shadow-sm border-0 mb-4"><div className="card-body">
                    <div className="row g-3 align-items-end">
                        <div className="col-lg-4"><label className="form-label">Report</label><select className="form-select" value={reportId} onChange={(e) => setReportId(e.target.value)}>{reportOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
                        <div className="col-sm-4 col-lg-2"><label className="form-label">From</label><input type="date" className="form-control" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div>
                        <div className="col-sm-4 col-lg-2"><label className="form-label">To</label><input type="date" className="form-control" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></div>
                        <div className="col-sm-4 col-lg-4 d-flex gap-2"><button className="btn btn-primary flex-fill" onClick={load} disabled={loading}>{loading ? "Loading…" : "Apply filters"}</button><button className="btn btn-outline-success" onClick={exportCsv} disabled={loading}><i className="bi bi-download me-1" />CSV</button></div>
                    </div>
                </div></div>

                <div className="card shadow-sm border-0">
                    <div className="card-header bg-white d-flex justify-content-between align-items-center py-3"><h5 className="mb-0">{selected.name}</h5><span className="text-muted small">{count} {selected.rowsKey === "summary" ? "invoices" : "records"}</span></div>
                    {reportId === "gst-summary" && data?.summary && <div className="card-body border-bottom"><div className="row g-3">{[["Taxable value", data.summary.taxableValuePaisa], ["CGST", data.summary.cgstPaisa], ["SGST", data.summary.sgstPaisa], ["IGST", data.summary.igstPaisa], ["Invoice total", data.summary.totalAmountPaisa]].map(([label, value]) => <div className="col-6 col-lg" key={label}><div className="small text-muted">{label}</div><div className="fw-semibold">{money(value)}</div></div>)}</div></div>}
                    <div className="table-responsive"><table className="table table-hover align-middle mb-0"><thead className="table-light"><tr>{columns.map(([label]) => <th key={label}>{label}</th>)}</tr></thead><tbody>
                        {loading ? <tr><td colSpan={columns.length} className="text-center py-5">Loading report…</td></tr> : rows.length === 0 ? <tr><td colSpan={columns.length} className="text-center text-muted py-5">No data for the selected report and dates.</td></tr> : rows.map((row, index) => <tr key={row._id || row.invoiceNumber || index}>{columns.map(([label, render]) => <td key={label}>{render(row) ?? "—"}</td>)}</tr>)}
                    </tbody></table></div>
                </div>
            </div>
        </main>
    </div>;
}

export default Reports;
