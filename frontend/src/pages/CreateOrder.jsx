
import React, { useState } from "react";
import API from "../services/api";

function CreateOrder() {
    const [customerName, setCustomerName] = useState("");
    const [productName, setProductName] = useState("Murukku 200g");
    const [quantity, setQuantity] = useState(1);
    const [unitPrice, setUnitPrice] = useState(50);

    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            const orderNumber = "ORD" + Date.now();

            const response = await API.post("/orders", {
                orderNumber,
                customerName,
                items: [
                    {
                        productName,
                        quantity: Number(quantity),
                        unitPrice: Number(unitPrice)
                    }
                ]
            });

            alert(response.data.message);

            setCustomerName("");
            setQuantity(1);

        } catch (error) {
            alert(
                error.response?.data?.message ||
                "Failed to submit order"
            );
        }
    };

    return (
        <div className="container mt-5">
            <div className="card shadow p-4 mx-auto" style={{ maxWidth: "600px" }}>
                <h2 className="mb-4">Create New Order</h2>

                <form onSubmit={handleSubmit}>
                    <div className="mb-3">
                        <label className="form-label">Customer Name</label>
                        <input
                            type="text"
                            className="form-control"
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            required
                        />
                    </div>

                    <div className="mb-3">
                        <label className="form-label">Product</label>
                        <input
                            type="text"
                            className="form-control"
                            value={productName}
                            onChange={(e) => setProductName(e.target.value)}
                            required
                        />
                    </div>

                    <div className="mb-3">
                        <label className="form-label">Quantity</label>
                        <input
                            type="number"
                            className="form-control"
                            min="1"
                            value={quantity}
                            onChange={(e) => setQuantity(e.target.value)}
                            required
                        />
                    </div>

                    <div className="mb-3">
                        <label className="form-label">Unit Price (₹)</label>
                        <input
                            type="number"
                            className="form-control"
                            min="0"
                            value={unitPrice}
                            onChange={(e) => setUnitPrice(e.target.value)}
                            required
                        />
                    </div>

                    <button type="submit" className="btn btn-primary w-100">
                        Submit Order
                    </button>
                </form>
            </div>
        </div>
    );
}

export default CreateOrder;
