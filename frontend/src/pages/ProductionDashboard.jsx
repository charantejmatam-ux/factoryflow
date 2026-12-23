import { useEffect, useMemo, useState } from "react";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import API from "../services/api";

function ProductionDashboard() {
    const [products, setProducts] = useState([]);
    const [materials, setMaterials] = useState([]);
    const [boms, setBoms] = useState([]);
    const [productId, setProductId] = useState("");
    const [batchCount, setBatchCount] = useState("1");
    const [plan, setPlan] = useState(null);
    const [bomProduct, setBomProduct] = useState("");
    const [expectedOutput, setExpectedOutput] = useState("");
    const [bomRows, setBomRows] = useState([{ rawMaterial: "", quantity: "" }]);
    const [actualValues, setActualValues] = useState({});
    const [wasteValues, setWasteValues] = useState({});
    const [labourCost, setLabourCost] = useState("");
    const [powerCost, setPowerCost] = useState("");
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const load = async () => {
        try {
            const [productRes, materialRes, bomRes] = await Promise.all([
                API.get("/products"), API.get("/raw-materials"), API.get("/boms")
            ]);
            setProducts(productRes.data);
            setMaterials(materialRes.data);
            setBoms(bomRes.data.boms || []);
        } catch (err) {
            setError(err.response?.data?.message || "Could not load production setup.");
        } finally { setLoading(false); }
    };
    useEffect(() => { load(); }, []);

    const activeBom = useMemo(() => boms.find((bom) => bom.product?._id === productId && bom.isActive), [boms, productId]);
    const activeMaterials = useMemo(() => (activeBom?.materials || []).map((row) => ({
        id: row.rawMaterial?._id,
        name: row.rawMaterial?.name || "Material",
        category: row.rawMaterial?.category,
        unit: row.unit,
        planned: Number(row.quantity) * Number(batchCount || 1)
    })), [activeBom, batchCount]);

    const generatePlan = async (event) => {
        event.preventDefault(); setBusy(true); setError(""); setNotice("");
        try {
            const response = await API.post("/production/start", { productId, batchCount: Number(batchCount) });
            setPlan(response.data);
            const initial = {};
            response.data.plannedMaterials.forEach((item) => { initial[item.rawMaterial] = String(item.quantity); });
            setActualValues(initial); setWasteValues({});
            setNotice(response.data.canStartProduction ? "Plan is ready. Record actual consumption and complete the run." : "Some materials are short. Purchase stock before completing this run.");
        } catch (err) { setError(err.response?.data?.message || "Could not generate production plan."); }
        finally { setBusy(false); }
    };

    const saveBom = async (event) => {
        event.preventDefault(); setBusy(true); setError(""); setNotice("");
        try {
            await API.post("/boms", {
                productId: bomProduct,
                expectedOutput: Number(expectedOutput),
                materials: bomRows.map((row) => {
                    const material = materials.find((item) => item._id === row.rawMaterial);
                    return { rawMaterial: row.rawMaterial, quantity: Number(row.quantity), unit: material?.unit };
                })
            });
            setNotice("BOM version created and activated.");
            setBomRows([{ rawMaterial: "", quantity: "" }]); setExpectedOutput("");
            await load();
        } catch (err) { setError(err.response?.data?.message || "Could not save BOM."); }
        finally { setBusy(false); }
    };

    const completeRun = async (event) => {
        event.preventDefault(); setBusy(true); setError(""); setNotice("");
        try {
            const body = {
                productId, batchCount: Number(batchCount), actualGoodOutput: Number(event.currentTarget.actualGoodOutput.value),
                labourCostPaisa: Math.round(Number(labourCost || 0) * 100),
                powerGasCostPaisa: Math.round(Number(powerCost || 0) * 100),
                actualMaterials: activeMaterials.filter((item) => item.category === "raw_material").map((item) => ({
                    rawMaterialId: item.id, quantity: Number(actualValues[item.id]), wastedQuantity: Number(wasteValues[item.id] || 0)
                })),
                packagingUsage: activeMaterials.filter((item) => item.category === "packaging").map((item) => ({
                    rawMaterialId: item.id, quantity: Number(actualValues[item.id]), damagedQuantity: Number(wasteValues[item.id] || 0)
                }))
            };
            const response = await API.post("/production/complete", body);
            setNotice(`Production completed. Yield variance: ${response.data.yieldVariance}%.`);
            setPlan(null); setLabourCost(""); setPowerCost("");
        } catch (err) { setError(err.response?.data?.message || "Could not complete production run."); }
        finally { setBusy(false); }
    };

    const setBomField = (index, key, value) => setBomRows((rows) => rows.map((row, i) => i === index ? { ...row, [key]: value } : row));

    return <div className="d-flex min-vh-100">
        <Sidebar />
        <main className="flex-grow-1 bg-light" style={{ minWidth: 0 }}>
            <Navbar />
            <div className="container-fluid p-4">
                <h2 className="fw-bold mb-1">Production</h2>
                <p className="text-muted mb-4">Manage product recipes, check material availability and record completed batches.</p>
                {error && <div className="alert alert-danger">{error}</div>}
                {notice && <div className="alert alert-info">{notice}</div>}
                {loading ? <div className="card border-0 shadow-sm"><div className="card-body">Loading production data…</div></div> : <>
                    <div className="row g-4 mb-4">
                        <div className="col-xl-5">
                            <div className="card border-0 shadow-sm h-100">
                                <div className="card-header bg-white py-3"><h5 className="mb-0">Create BOM version</h5></div>
                                <div className="card-body">
                                    <form onSubmit={saveBom}>
                                        <label className="form-label">Product</label>
                                        <select className="form-select mb-3" required value={bomProduct} onChange={(e) => setBomProduct(e.target.value)}><option value="">Choose product</option>{products.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select>
                                        <label className="form-label">Expected output per batch (packets)</label>
                                        <input type="number" min="1" className="form-control mb-3" required value={expectedOutput} onChange={(e) => setExpectedOutput(e.target.value)} />
                                        <div className="d-flex justify-content-between align-items-center mb-2"><label className="form-label mb-0">Materials per batch</label><button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setBomRows([...bomRows, { rawMaterial: "", quantity: "" }])}>Add row</button></div>
                                        {bomRows.map((row, index) => {
                                            const material = materials.find((item) => item._id === row.rawMaterial);
                                            return <div className="row g-2 mb-2" key={index}>
                                                <div className="col-7"><select className="form-select" required value={row.rawMaterial} onChange={(e) => setBomField(index, "rawMaterial", e.target.value)}><option value="">Choose material</option>{materials.map((item) => <option key={item._id} value={item._id}>{item.name} · {item.category}</option>)}</select></div>
                                                <div className="col-4"><div className="input-group"><input type="number" min="0.001" step="0.001" className="form-control" required value={row.quantity} onChange={(e) => setBomField(index, "quantity", e.target.value)} /><span className="input-group-text">{material?.unit || "unit"}</span></div></div>
                                                <div className="col-1 d-flex align-items-center"><button type="button" className="btn btn-link text-danger p-0" aria-label="Remove material" disabled={bomRows.length === 1} onClick={() => setBomRows(bomRows.filter((_, i) => i !== index))}><i className="bi bi-x-lg" /></button></div>
                                            </div>;
                                        })}
                                        <button className="btn btn-success mt-3" disabled={busy}>Save and activate BOM</button>
                                    </form>
                                </div>
                            </div>
                        </div>
                        <div className="col-xl-7">
                            <div className="card border-0 shadow-sm h-100">
                                <div className="card-header bg-white py-3"><h5 className="mb-0">Plan production</h5></div>
                                <div className="card-body">
                                    <form className="row g-3 align-items-end" onSubmit={generatePlan}>
                                        <div className="col-md-7"><label className="form-label">Product with active BOM</label><select className="form-select" required value={productId} onChange={(e) => { setProductId(e.target.value); setPlan(null); }}><option value="">Choose product</option>{products.map((p) => <option key={p._id} value={p._id}>{p.name}{boms.some((bom) => bom.product?._id === p._id && bom.isActive) ? "" : " (no active BOM)"}</option>)}</select></div>
                                        <div className="col-md-2"><label className="form-label">Batches</label><input type="number" min="1" step="1" className="form-control" required value={batchCount} onChange={(e) => setBatchCount(e.target.value)} /></div>
                                        <div className="col-md-3"><button className="btn btn-primary w-100" disabled={busy}>{busy ? "Working…" : "Generate plan"}</button></div>
                                    </form>
                                    {activeBom && <div className="small text-muted mt-3">Active BOM v{activeBom.version} · expected {activeBom.expectedOutput * Number(batchCount || 1)} packets</div>}
                                    {plan && <div className="mt-4">
                                        <div className={`alert ${plan.canStartProduction ? "alert-success" : "alert-warning"} py-2`}>{plan.canStartProduction ? "All planned materials are available." : "Material shortage found. The run cannot be completed until stock is available."}</div>
                                        <div className="table-responsive"><table className="table table-sm align-middle"><thead className="table-light"><tr><th>Material</th><th>Required</th><th>Available</th><th>Check</th></tr></thead><tbody>{plan.stockAvailability.map((item) => <tr key={item.materialName}><td>{item.materialName}</td><td>{item.requiredQuantity} {item.unit}</td><td>{item.availableQuantity} {item.unit}</td><td>{item.sufficient ? <span className="badge bg-success">Ready</span> : <span className="badge bg-danger">Short</span>}</td></tr>)}</tbody></table></div>
                                    </div>}
                                </div>
                            </div>
                        </div>
                    </div>

                    {plan && activeBom && <div className="card border-0 shadow-sm">
                        <div className="card-header bg-white py-3"><h5 className="mb-0">Complete production run</h5></div>
                        <div className="card-body">
                            {!plan.canStartProduction && <div className="text-muted mb-3">Completion is available after all required stock is received.</div>}
                            <form onSubmit={completeRun}>
                                <h6 className="mb-3">Actual usage</h6>
                                <div className="table-responsive"><table className="table align-middle"><thead className="table-light"><tr><th>Item</th><th>Planned</th><th>Actual used</th><th>Wasted / damaged</th></tr></thead><tbody>{activeMaterials.map((item) => <tr key={item.id}><td>{item.name}<div className="small text-muted">{item.category === "packaging" ? "Packaging" : "Raw material"}</div></td><td>{item.planned} {item.unit}</td><td><div className="input-group"><input type="number" min="0.001" step="0.001" required className="form-control" value={actualValues[item.id] || ""} onChange={(e) => setActualValues({ ...actualValues, [item.id]: e.target.value })} /><span className="input-group-text">{item.unit}</span></div></td><td><input type="number" min="0" step="0.001" className="form-control" value={wasteValues[item.id] || ""} onChange={(e) => setWasteValues({ ...wasteValues, [item.id]: e.target.value })} placeholder="0" /></td></tr>)}</tbody></table></div>
                                <div className="row g-3">
                                    <div className="col-md-4"><label className="form-label">Good packets produced</label><input name="actualGoodOutput" type="number" min="1" step="1" className="form-control" required /></div>
                                    <div className="col-md-4"><label className="form-label">Labour cost (₹)</label><input type="number" min="0" step="0.01" className="form-control" value={labourCost} onChange={(e) => setLabourCost(e.target.value)} /></div>
                                    <div className="col-md-4"><label className="form-label">Power / gas cost (₹)</label><input type="number" min="0" step="0.01" className="form-control" value={powerCost} onChange={(e) => setPowerCost(e.target.value)} /></div>
                                </div>
                                <button className="btn btn-success mt-4" disabled={busy || !plan.canStartProduction}>{busy ? "Saving…" : "Complete run"}</button>
                            </form>
                        </div>
                    </div>}
                </>}
            </div>
        </main>
    </div>;
}

export default ProductionDashboard;
