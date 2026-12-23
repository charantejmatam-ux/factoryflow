
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import { useState, useEffect } from "react";
import API from "../services/api";


function Orders() {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);

    const fetchOrders = async () => {
        try {
            const response = await API.get("/orders");
            setOrders(response.data);
        } catch (error) {
            alert(error.response?.data?.message || "Failed to fetch orders");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchOrders();
    }, []);

    const handleApprove = async (id) => {
        try {
            await API.put(`/orders/${id}/approve`);
            alert("Order approved successfully!");
            fetchOrders();
        } catch (error) {
            alert(
                error.response?.data?.message ||
                "Failed to approve order"
            );
        }
    };

    const handleReject = async (id) => {
        try {
            await API.put(`/orders/${id}/reject`);
            alert("Order rejected successfully!");
            fetchOrders();
        } catch (error) {
            alert(
                error.response?.data?.message ||
                "Failed to reject order"
            );
        }
    };

    return (
        <div className="d-flex">
            <Sidebar />

            <div className="flex-grow-1 bg-light">
                <Navbar />

                <div className="container-fluid p-4">
                    <h2 className="mb-4">Orders</h2>

                    <div className="card shadow-sm border-0">
                        <div className="card-body">
                            <div className="table-responsive">
                                <table className="table table-hover align-middle">
                                    <thead className="table-light">
                                        <tr>
                                            <th>Order ID</th>
                                            <th>Customer</th>
                                            <th>Salesman</th>
                                            <th>Quantity</th>
                                            <th>Amount</th>
                                            <th>Status</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {loading ? (
                                            <tr>
                                                <td colSpan="7" className="text-center">
                                                    Loading orders...
                                                </td>
                                            </tr>
                                        ) : orders.length === 0 ? (
                                            <tr>
                                                <td colSpan="7" className="text-center">
                                                    No orders found.
                                                </td>
                                            </tr>
                                        ) : (
                                            orders.map((order) => {
                                                const status = order.status?.toLowerCase();
                                                const quantity = (order.items || []).reduce(
                                                    (total, item) => total + item.quantity,
                                                    0
                                                );
                                                const statusClass = {
                                                    pending: "bg-warning text-dark",
                                                    approved: "bg-success",
                                                    rejected: "bg-danger"
                                                }[status] || "bg-secondary";

                                                return (
                                                    <tr key={order._id}>
                                                        <td>{order.orderNumber}</td>
                                                        <td>{order.customerName}</td>
                                                        <td>{order.salesman?.name || "—"}</td>
                                                        <td>{quantity}</td>
                                                        <td>
                                                            ₹{Number(order.totalAmount || 0).toLocaleString("en-IN")}
                                                        </td>
                                                        <td>
                                                            <span className={`badge ${statusClass}`}>
                                                                {status
                                                                    ? status.charAt(0).toUpperCase() + status.slice(1)
                                                                    : "Unknown"}
                                                            </span>
                                                        </td>
                                                        <td>
                                                            {status === "pending" ? (
                                                                <>
                                                                    <button
                                                                        className="btn btn-success btn-sm me-2"
                                                                        onClick={() => handleApprove(order._id)}
                                                                    >
                                                                        Approve
                                                                    </button>
                                                                    <button
                                                                        className="btn btn-danger btn-sm"
                                                                        onClick={() => handleReject(order._id)}
                                                                    >
                                                                        Reject
                                                                    </button>
                                                                </>
                                                            ) : (
                                                                <span className="text-muted">Completed</span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                </div>
            </div>
        </div>
    );
}

export default Orders;
