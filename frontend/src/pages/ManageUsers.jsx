
import React, { useState } from "react";
import API from "../services/api";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

function ManageUsers() {

    const user = JSON.parse(localStorage.getItem("user") || "null");

    const allowedRoles = user?.role === "owner"
        ? ["admin", "salesman", "production", "accountant"]
        : ["salesman", "production", "accountant"];

    const [saving, setSaving] = useState(false);

    const [formData, setFormData] = useState({
        name: "",
        email: "",
        phone: "",
        password: "",
        role: allowedRoles[0]
    });

    const handleChange = (e) => {
        const { name, value } = e.target;

        setFormData({
            ...formData,
            [name]: value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            setSaving(true);

            await API.post("/auth/create-user", formData);

            alert("Employee account created successfully!");

            setFormData({
                name: "",
                email: "",
                phone: "",
                password: "",
                role: allowedRoles[0]
            });

        } catch (error) {
            alert(
                error.response?.data?.message ||
                "Failed to create employee account"
            );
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

                    <h2 className="mb-4">Manage Users</h2>

                    <div className="card shadow-sm border-0">

                        <div className="card-body">

                            <h5 className="mb-4">
                                Create Employee Account
                            </h5>

                            <form onSubmit={handleSubmit}>

                                <div className="row">

                                    <div className="col-md-6 mb-3">
                                        <label className="form-label">
                                            Employee Name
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
                                            Email
                                        </label>

                                        <input
                                            type="email"
                                            className="form-control"
                                            name="email"
                                            value={formData.email}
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
                                        />
                                    </div>

                                    <div className="col-md-6 mb-3">
                                        <label className="form-label">
                                            Password
                                        </label>

                                        <input
                                            type="password"
                                            className="form-control"
                                            name="password"
                                            value={formData.password}
                                            onChange={handleChange}
                                            minLength="8"
                                            required
                                        />
                                    </div>

                                    <div className="col-md-6 mb-3">
                                        <label className="form-label">
                                            Role
                                        </label>

                                        <select
                                            className="form-select"
                                            name="role"
                                            value={formData.role}
                                            onChange={handleChange}
                                        >
                                            {allowedRoles.map((role) => (
                                                <option
                                                    key={role}
                                                    value={role}
                                                >
                                                    {role.charAt(0).toUpperCase() + role.slice(1)}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                </div>

                                <button
                                    type="submit"
                                    className="btn btn-success"
                                    disabled={saving}
                                >
                                    {saving
                                        ? "Creating..."
                                        : "Create Account"}
                                </button>

                            </form>

                        </div>

                    </div>

                </div>

            </div>

        </div>
    );
}

export default ManageUsers;
