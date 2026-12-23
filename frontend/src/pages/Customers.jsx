
import React, { useState, useEffect } from "react";
import API from "../services/api";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

function Customers() {

    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);

    const [showModal, setShowModal] = useState(false);
    const [saving, setSaving] = useState(false);

    const [formData, setFormData] = useState({
        name: "",
        phone: "",
        email: "",
        address: "",
        state: "",
        stateCode: "",
        gstin: "",
        customerType: "retailer"
    });

    // Get all customers
    const fetchCustomers = async () => {
        try {
           const response = await API.get("/customers");

console.log("Customer API Response:", response.data);

setCustomers(response.data);
        } catch (error) {
            alert(error.response?.data?.message || "Failed to fetch customers");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCustomers();
    }, []);

    // Handle input changes
    const handleChange = (e) => {
        const { name, value } = e.target;

        setFormData({
            ...formData,
            [name]: value
        });
    };

    // Close modal and reset form
    const closeModal = () => {
        setShowModal(false);

        setFormData({
            name: "",
            phone: "",
            email: "",
            address: "",
            state: "",
            stateCode: "",
            gstin: "",
            customerType: "retailer"
        });
    };

    // Add customer
    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            setSaving(true);

            await API.post("/customers", formData);

            alert("Customer added successfully!");

            closeModal();
            fetchCustomers();

        } catch (error) {
            alert(error.response?.data?.message || "Failed to add customer");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="d-flex">

            <Sidebar />

            <div className="flex-grow-1 bg-light">

                <Navbar />

                <div className="container-fluid p-4">

                    {/* Heading */}
                    <div className="d-flex justify-content-between align-items-center mb-4">

                        <h2>Customer Master</h2>

                        <button
                            className="btn btn-success"
                            onClick={() => setShowModal(true)}
                        >
                            <i className="bi bi-plus-lg me-2"></i>
                            Add Customer
                        </button>

                    </div>

                    {/* Customer Table */}
                    <div className="card shadow-sm border-0">

                        <div className="card-body">

                            <div className="table-responsive">

                                <table className="table table-hover align-middle">

                                    <thead className="table-light">
                                        <tr>
                                            <th>Customer ID</th>
                                            <th>Name</th>
                                            <th>Phone</th>
                                            <th>State</th>
                                            <th>GSTIN</th>
                                            <th>Type</th>
                                        </tr>
                                    </thead>

                                    <tbody>

                                        {loading ? (
                                            <tr>
                                                <td colSpan="6" className="text-center">
                                                    Loading customers...
                                                </td>
                                            </tr>
                                        ) : customers.length === 0 ? (
                                            <tr>
                                                <td colSpan="6" className="text-center">
                                                    No customers found.
                                                </td>
                                            </tr>
                                        ) : (
                                            customers.map((customer) => (
                                                <tr key={customer._id}>
                                                    <td>
                                                        {customer._id.slice(-6).toUpperCase()}
                                                    </td>

                                                    <td>{customer.name}</td>

                                                    <td>{customer.phone}</td>

                                                    <td>{customer.state}</td>

                                                    <td>{customer.gstin || "Not Registered"}</td>

                                                    <td>
                                                        <span className={`badge ${
                                                            customer.customerType === "retailer"
                                                                ? "bg-primary"
                                                                : "bg-info text-dark"
                                                        }`}>
                                                            {customer.customerType}
                                                        </span>
                                                    </td>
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

            {/* Add Customer Modal */}
            {showModal && (
                <>
                    <div className="modal-backdrop fade show"></div>

                    <div
                        className="modal fade show d-block"
                        tabIndex="-1"
                        role="dialog"
                    >
                        <div className="modal-dialog modal-dialog-centered modal-lg">

                            <div className="modal-content">

                                <div className="modal-header">

                                    <h5 className="modal-title">
                                        Add New Customer
                                    </h5>

                                    <button
                                        type="button"
                                        className="btn-close"
                                        onClick={closeModal}
                                    ></button>

                                </div>

                                <form onSubmit={handleSubmit}>

                                    <div className="modal-body">

                                        <div className="row">

                                            <div className="col-md-6 mb-3">
                                                <label className="form-label">
                                                    Customer Name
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

                                            <div className="col-md-6 mb-3">
                                                <label className="form-label">
                                                    Phone Number
                                                </label>

                                                <input
                                                    type="tel"
                                                    className="form-control"
                                                    name="phone"
                                                    value={formData.phone}
                                                    onChange={handleChange}
                                                    pattern="[0-9]{10}"
                                                    maxLength="10"
                                                    title="Enter a 10-digit phone number"
                                                    required
                                                />
                                            </div>

                                        </div>

                                        <div className="mb-3">
                                            <label className="form-label">
                                                Email
                                            </label>

                                            <input
                                                type="email"
                                                className="form-control"
                                                name="email"
                                                value={formData.email}
                                                onChange={handleChange}
                                            />
                                        </div>

                                        <div className="mb-3">
                                            <label className="form-label">
                                                Address
                                            </label>

                                            <textarea
                                                className="form-control"
                                                name="address"
                                                value={formData.address}
                                                onChange={handleChange}
                                                rows="2"
                                                required
                                            ></textarea>
                                        </div>

                                        <div className="row">

                                            <div className="col-md-6 mb-3">
                                                <label className="form-label">
                                                    State
                                                </label>

                                                <input
                                                    type="text"
                                                    className="form-control"
                                                    name="state"
                                                    value={formData.state}
                                                    onChange={handleChange}
                                                    required
                                                />
                                            </div>

                                            <div className="col-md-6 mb-3">
                                                <label className="form-label">
                                                    State Code
                                                </label>

                                                <input
                                                    type="text"
                                                    className="form-control"
                                                    name="stateCode"
                                                    value={formData.stateCode}
                                                    onChange={handleChange}
                                                    required
                                                />
                                            </div>

                                        </div>

                                        <div className="mb-3">
                                            <label className="form-label">
                                                GSTIN (Optional)
                                            </label>

                                            <input
                                                type="text"
                                                className="form-control"
                                                name="gstin"
                                                value={formData.gstin}
                                                onChange={handleChange}
                                                maxLength="15"
                                            />
                                        </div>

                                        <div className="mb-3">
                                            <label className="form-label">
                                                Customer Type
                                            </label>

                                            <select
                                                className="form-select"
                                                name="customerType"
                                                value={formData.customerType}
                                                onChange={handleChange}
                                            >
                                                <option value="retailer">
                                                    Retailer
                                                </option>

                                                <option value="distributor">
                                                    Distributor
                                                </option>
                                            </select>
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
                                            {saving ? "Saving..." : "Save Customer"}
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

export default Customers;
