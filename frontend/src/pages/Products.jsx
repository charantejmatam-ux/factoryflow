import React, { useState, useEffect } from "react";
import API from "../services/api";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

function Products() {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
const [showModal, setShowModal] = useState(false);
const [saving, setSaving] = useState(false);

const [formData, setFormData] = useState({
    name: "",
    packSize: "",
    packUnit: "g",
    sellingPrice: "",
    gstRate: 5,
    hsnCode: ""
});
// Open the modal
const openModal = () => {
    setShowModal(true);
};

// Close the modal and clear the form
const closeModal = () => {
    setShowModal(false);

    setFormData({
        name: "",
        packSize: "",
        packUnit: "g",
        sellingPrice: "",
        gstRate: 5,
        hsnCode: ""
    });
};

// Handle changes in form inputs
const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData({
        ...formData,
        [name]: value
    });
};

// Submit product
const handleSubmit = async (e) => {
    e.preventDefault();

    try {
        setSaving(true);

        const productData = {
            ...formData,
            packSize: Number(formData.packSize),
            sellingPrice: Number(formData.sellingPrice),
            gstRate: Number(formData.gstRate)
        };

        await API.post("/products", productData);

        alert("Product added successfully!");

        closeModal();

        fetchProducts();

    } catch (error) {
        alert(error.response?.data?.message || "Failed to add product");
    } finally {
        setSaving(false);
    }
};
    const fetchProducts = async () => {
        try {
            const response = await API.get("/products");
            setProducts(response.data);
        } catch (error) {
            alert(error.response?.data?.message || "Failed to fetch products");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchProducts();
    }, []);

    return (
        <div className="d-flex">
            <Sidebar />

            <div className="flex-grow-1 bg-light">
                <Navbar />

                <div className="container-fluid p-4">
                <div className="d-flex justify-content-between align-items-center mb-4">
    <h2>Product Master</h2>

    <button
        className="btn btn-success"
        onClick={openModal}
    >
        <i className="bi bi-plus-lg me-2"></i>
        Add Product
    </button>
</div>

                    <div className="card shadow-sm border-0">
                        <div className="card-body">
                            <div className="table-responsive">
                                <table className="table table-hover align-middle">
                                    <thead className="table-light">
                                        <tr>
                                            <th>Product Name</th>
                                            <th>Pack Size</th>
                                            <th>Selling Price</th>
                                            <th>GST</th>
                                            <th>HSN Code</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {loading ? (
                                            <tr>
                                                <td colSpan="5" className="text-center">
                                                    Loading products...
                                                </td>
                                            </tr>
                                        ) : products.length === 0 ? (
                                            <tr>
                                                <td colSpan="5" className="text-center">
                                                    No products found.
                                                </td>
                                            </tr>
                                        ) : (
                                            products.map((product) => (
                                                <tr key={product._id}>
                                                    <td>{product.name}</td>
                                                    <td>
                                                        {product.packSize} {product.packUnit}
                                                    </td>
                                                   <td>₹{(product.sellingPricePaisa / 100).toFixed(2)}</td>
                                                    <td>{product.gstRate}%</td>
                                                    <td>{product.hsnCode}</td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            {showModal && (
    <>
        <div className="modal-backdrop fade show"></div>

        <div
            className="modal fade show d-block"
            tabIndex="-1"
            role="dialog"
        >
            <div className="modal-dialog modal-dialog-centered">
                <div className="modal-content">

                    <div className="modal-header">
                        <h5 className="modal-title">
                            Add New Product
                        </h5>

                        <button
                            type="button"
                            className="btn-close"
                            onClick={closeModal}
                        ></button>
                    </div>

                    <form onSubmit={handleSubmit}>

                        <div className="modal-body">

                            <div className="mb-3">
                                <label className="form-label">
                                    Product Name
                                </label>

                                <input
                                    type="text"
                                    className="form-control"
                                    name="name"
                                    value={formData.name}
                                    onChange={handleChange}
                                    required
                                />
                            </div>

                            <div className="row">

                                <div className="col-md-6 mb-3">
                                    <label className="form-label">
                                        Pack Size
                                    </label>

                                    <input
                                        type="number"
                                        className="form-control"
                                        name="packSize"
                                        value={formData.packSize}
                                        onChange={handleChange}
                                        min="1"
                                        required
                                    />
                                </div>

                                <div className="col-md-6 mb-3">
                                    <label className="form-label">
                                        Pack Unit
                                    </label>

                                    <select
                                        className="form-select"
                                        name="packUnit"
                                        value={formData.packUnit}
                                        onChange={handleChange}
                                    >
                                        <option value="g">Grams</option>
                                        <option value="kg">Kilograms</option>
                                    </select>
                                </div>

                            </div>

                            <div className="row">

                                <div className="col-md-6 mb-3">
                                    <label className="form-label">
                                        Selling Price (₹)
                                    </label>

                                    <input
                                        type="number"
                                        className="form-control"
                                        name="sellingPrice"
                                        value={formData.sellingPrice}
                                        onChange={handleChange}
                                        min="0"
                                        step="0.01"
                                        required
                                    />
                                </div>

                                <div className="col-md-6 mb-3">
                                    <label className="form-label">
                                        GST Rate (%)
                                    </label>

                                    <input
                                        type="number"
                                        className="form-control"
                                        name="gstRate"
                                        value={formData.gstRate}
                                        onChange={handleChange}
                                        min="0"
                                        required
                                    />
                                </div>

                            </div>

                            <div className="mb-3">
                                <label className="form-label">
                                    HSN Code
                                </label>

                                <input
                                    type="text"
                                    className="form-control"
                                    name="hsnCode"
                                    value={formData.hsnCode}
                                    onChange={handleChange}
                                    required
                                />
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
                                className="btn btn-success"
                                disabled={saving}
                            >
                                {saving ? "Saving..." : "Save Product"}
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

export default Products;