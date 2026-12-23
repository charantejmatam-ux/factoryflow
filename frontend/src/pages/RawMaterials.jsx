
import React, { useState, useEffect } from "react";
import API from "../services/api";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

function RawMaterials() {
    const [materials, setMaterials] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [saving, setSaving] = useState(false);

 const [formData, setFormData] = useState({
    name: "",
    category: "raw_material",
    unit: "kg",
    openingStock: "",
    purchaseRate: "",
    reorderLevel: "",
    supplier: ""
});

    // Fetch all raw materials
    const fetchMaterials = async () => {
        try {
            const response = await API.get("/raw-materials");
            setMaterials(response.data);
        } catch (error) {
            alert(error.response?.data?.message || "Failed to fetch materials");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchMaterials();
    }, []);

    // Handle form inputs
    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    // Reset modal
    const closeModal = () => {
        setShowModal(false);
       setFormData({
    name: "",
    category: "raw_material",
    unit: "kg",
    openingStock: "",
    purchaseRate: "",
    reorderLevel: "",
    supplier: ""
});
    };

    // Add material
    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            setSaving(true);

        const response = await API.post("/raw-materials", {
    name: formData.name,
    category: formData.category,
    unit: formData.unit,
    openingStock: Number(formData.openingStock),
    purchaseRatePaisa: Math.round(Number(formData.purchaseRate) * 100),
    supplier: formData.supplier,
    reorderLevel: Number(formData.reorderLevel)
});
            alert(response.data.message);

            closeModal();
            fetchMaterials();

        } catch (error) {
            alert(error.response?.data?.message || "Failed to add material");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="d-flex">
            <Sidebar />

            <div className="flex-grow-1 bg-light min-vh-100">
                <Navbar />

                <div className="container-fluid p-4">

                    <div className="d-flex justify-content-between align-items-center mb-4">
                        <div>
                            <h3 className="fw-bold">Raw Material Master</h3>
                            <p className="text-muted mb-0">
                                Manage raw and packaging materials
                            </p>
                        </div>

                        <button
                            className="btn btn-primary"
                            onClick={() => setShowModal(true)}
                        >
                            <i className="bi bi-plus-lg me-2"></i>
                            Add Material
                        </button>
                    </div>

                    <div className="card shadow-sm border-0">
                        <div className="card-body">

                            {loading ? (
                                <p className="text-center">Loading materials...</p>
                            ) : materials.length === 0 ? (
                                <p className="text-center text-muted">
                                    No materials added yet.
                                </p>
                            ) : (
                                <div className="table-responsive">
                                    <table className="table table-hover align-middle">
                                        <thead className="table-light">
                                            <tr>
                                                <th>Material</th>
                                                <th>Category</th>
                                                <th>Unit</th>
                                                <th>Opening Stock</th>
                                                <th>Purchase Rate</th>
                                                <th>Reorder Level</th>
                                                <th>Supplier</th>
                                            </tr>
                                        </thead>

                                        <tbody>
                                            {materials.map((material) => (
                                                <tr key={material._id}>
                                                    <td className="fw-semibold">
                                                        {material.name}
                                                    </td>
                                                    <td>
                                                        <span className="badge bg-info text-dark">
                                                            {material.category}
                                                        </span>
                                                    </td>
                                                    <td>{material.unit}</td>
                                                    <td>
                                                        {material.openingStock ?? 0} {material.unit}
                                                    </td>
                                                    <td>
                                                        {material.purchaseRatePaisa == null
                                                            ? "-"
                                                            : `₹${(material.purchaseRatePaisa / 100).toFixed(2)}`}
                                                    </td>
                                                    <td>
                                                        {material.reorderLevel} {material.unit}
                                                    </td>
                                                    <td>{material.supplier || "-"}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                        </div>
                    </div>

                </div>
            </div>

            {/* Add Material Modal */}
            {showModal && (
                <>
                    <div
                        className="modal d-block"
                        tabIndex="-1"
                        style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
                    >
                        <div className="modal-dialog modal-dialog-centered modal-lg">
                            <div className="modal-content">

                                <form onSubmit={handleSubmit}>
                                    <div className="modal-header">
                                        <h5 className="modal-title">Add New Material</h5>
                                        <button
                                            type="button"
                                            className="btn-close"
                                            onClick={closeModal}
                                        ></button>
                                    </div>

                                    <div className="modal-body">
                                        <div className="row g-3">

                                            <div className="col-md-6">
                                                <label className="form-label">Material Name</label>
                                                <input
                                                    type="text"
                                                    name="name"
                                                    className="form-control"
                                                    value={formData.name}
                                                    onChange={handleChange}
                                                    required
                                                />
                                            </div>

                                            <div className="col-md-6">
                                                <label className="form-label">Category</label>
                                                <select
                                                    name="category"
                                                    className="form-select"
                                                    value={formData.category}
                                                    onChange={handleChange}
                                                >
                                                    <option value="raw_material">Raw Material</option>
                                                    <option value="packaging">Packaging</option>
                                                </select>
                                            </div>

                                            <div className="col-md-6">
                                                <label className="form-label">Unit</label>
                                                <select
                                                    name="unit"
                                                    className="form-select"
                                                    value={formData.unit}
                                                    onChange={handleChange}
                                                >
                                                    <option value="kg">Kilogram (kg)</option>
                                                    <option value="g">Gram (g)</option>
                                                    <option value="litre">Litre</option>
                                                    <option value="piece">Piece</option>
                                                </select>
                                            </div>

                                            <div className="col-md-6">
                                                <label className="form-label">Opening Stock</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="any"
                                                    name="openingStock"
                                                    className="form-control"
                                                    value={formData.openingStock}
                                                    onChange={handleChange}
                                                    required
                                                />
                                            </div>

                                            <div className="col-md-6">
                                                <label className="form-label">Reorder Level</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="any"
                                                    name="reorderLevel"
                                                    className="form-control"
                                                    value={formData.reorderLevel}
                                                    onChange={handleChange}
                                                    required
                                                />
                                            </div>

                                            <div className="col-md-6">
                                                <label className="form-label">Purchase Rate (₹ per unit)</label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    name="purchaseRate"
                                                    className="form-control"
                                                    value={formData.purchaseRate}
                                                    onChange={handleChange}
                                                    required
                                                />
                                            </div>

                                            <div className="col-12">
                                                <label className="form-label">Supplier</label>
                                                <input
                                                    type="text"
                                                    name="supplier"
                                                    className="form-control"
                                                    value={formData.supplier}
                                                    onChange={handleChange}
                                                />
                                            </div>

                                        </div>
                                    </div>

                                    <div className="modal-footer">
                                        <button
                                            type="button"
                                            className="btn btn-secondary"
                                            onClick={closeModal}
                                        >
                                            Cancel
                                        </button>

                                        <button
                                            type="submit"
                                            className="btn btn-primary"
                                            disabled={saving}
                                        >
                                            {saving ? "Saving..." : "Save Material"}
                                        </button>
                                    </div>
                                </form>

                            </div>
                        </div>
                    </div>
                </>
            )}

        </div>
    );
}

export default RawMaterials;
