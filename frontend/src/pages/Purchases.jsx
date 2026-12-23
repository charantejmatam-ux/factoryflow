import { useEffect, useState } from "react";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import API from "../services/api";

const money = (paisa = 0) => `₹${(Number(paisa) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

function Purchases() {
    const [materials, setMaterials] = useState([]);
    const [purchases, setPurchases] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [form, setForm] = useState({ rawMaterialId: "", supplier: "", quantity: "", rate: "" });

    const load = async () => {
        try {
            const [materialResponse, purchaseResponse] = await Promise.all([
                API.get("/raw-materials"),
                API.get("/reports/purchases")
            ]);
            setMaterials(materialResponse.data);
            setPurchases(purchaseResponse.data.purchases || []);
            setError("");
        } catch (err) {
            setError(err.response?.data?.message || "Could not load purchase data.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { load(); }, []);

    const selectedMaterial = materials.find((item) => item._id === form.rawMaterialId);
    const amount = Number(form.quantity || 0) * Number(form.rate || 0);

    const submit = async (event) => {
        event.preventDefault();
        setSaving(true);
        setError("");
        setSuccess("");
        try {
            const response = await API.post("/purchases", {
                rawMaterialId: form.rawMaterialId,
                supplier: form.supplier.trim(),
                quantity: Number(form.quantity),
                ratePerUnitPaisa: Math.round(Number(form.rate) * 100)
            });
            setSuccess(`Purchase recorded. Total: ${money(response.data.totalAmountPaisa)}.`);
            setForm({ rawMaterialId: "", supplier: "", quantity: "", rate: "" });
            await load();
        } catch (err) {
            setError(err.response?.data?.message || "Could not record purchase.");
        } finally {
            setSaving(false);
        }
    };

    return <div className="d-flex min-vh-100">
        <Sidebar />
        <main className="flex-grow-1 bg-light" style={{ minWidth: 0 }}>
            <Navbar />
            <div className="container-fluid p-4">
                <h2 className="fw-bold mb-1">Purchases</h2>
                <p className="text-muted mb-4">Record material receipts. Each purchase also updates inventory and FIFO stock lots.</p>
                {error && <div className="alert alert-danger">{error}</div>}
                {success && <div className="alert alert-success">{success}</div>}

                <div className="card shadow-sm border-0 mb-4">
                    <div className="card-header bg-white py-3"><h5 className="mb-0">Record purchase</h5></div>
                    <div className="card-body">
                        <form onSubmit={submit}>
                            <div className="row g-3 align-items-end">
                                <div className="col-md-3">
                                    <label className="form-label">Material</label>
                                    <select className="form-select" required value={form.rawMaterialId} onChange={(e) => setForm({ ...form, rawMaterialId: e.target.value })}>
                                        <option value="">Choose material</option>
                                        {materials.map((material) => <option key={material._id} value={material._id}>{material.name} ({material.unit})</option>)}
                                    </select>
                                </div>
                                <div className="col-md-3">
                                    <label className="form-label">Supplier</label>
                                    <input className="form-control" required value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} />
                                </div>
                                <div className="col-md-2">
                                    <label className="form-label">Quantity {selectedMaterial && `(${selectedMaterial.unit})`}</label>
                                    <input type="number" min="0.001" step="0.001" className="form-control" required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
                                </div>
                                <div className="col-md-2">
                                    <label className="form-label">Rate per unit (₹)</label>
                                    <input type="number" min="0" step="0.01" className="form-control" required value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} />
                                </div>
                                <div className="col-md-2">
                                    <button className="btn btn-success w-100" disabled={saving || !materials.length}>{saving ? "Saving…" : "Record purchase"}</button>
                                </div>
                            </div>
                            <div className="text-muted small mt-3">Estimated total: <strong>{money(Math.round(amount * 100))}</strong></div>
                        </form>
                    </div>
                </div>

                <div className="card shadow-sm border-0">
                    <div className="card-header bg-white py-3"><h5 className="mb-0">Purchase history</h5></div>
                    <div className="table-responsive">
                        <table className="table table-hover align-middle mb-0">
                            <thead className="table-light"><tr><th>Date</th><th>Material</th><th>Supplier</th><th>Quantity</th><th>Rate</th><th>Total</th></tr></thead>
                            <tbody>
                                {loading ? <tr><td colSpan="6" className="text-center py-4">Loading purchases…</td></tr> : purchases.length === 0 ? <tr><td colSpan="6" className="text-center text-muted py-4">No purchases recorded.</td></tr> : purchases.map((purchase) => <tr key={purchase._id}>
                                    <td>{new Date(purchase.purchaseDate || purchase.createdAt).toLocaleDateString()}</td>
                                    <td className="fw-semibold">{purchase.rawMaterial?.name || "Unknown material"}</td>
                                    <td>{purchase.supplier}</td>
                                    <td>{purchase.quantity} {purchase.unit}</td>
                                    <td>{money(purchase.ratePerUnitPaisa)}</td>
                                    <td>{money(purchase.totalAmountPaisa)}</td>
                                </tr>)}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </main>
    </div>;
}

export default Purchases;
