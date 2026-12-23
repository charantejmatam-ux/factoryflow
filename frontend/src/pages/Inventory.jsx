
import { useState, useEffect } from "react";
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";
import API from "../services/api";

function Inventory() {

    const [stock, setStock] = useState([]);
    const [loading, setLoading] = useState(true);
    const [materials, setMaterials] = useState([]);
const [search, setSearch] = useState("");
    useEffect(() => {
        fetchStock();
    }, []);

    const fetchStock = async () => {
    try {
        const [stockResponse, materialResponse] = await Promise.all([
            API.get("/stock-ledger/summary"),
            API.get("/raw-materials")
        ]);

        setStock(stockResponse.data);
        setMaterials(materialResponse.data);

    } catch (error) {
        console.log("Error fetching inventory:", error);
    } finally {
        setLoading(false);
    }
};
const filteredStock = stock.filter((item) => {
    const material = materials.find(
        (m) => m._id === item.item
    );

    return material?.name
        .toLowerCase()
        .includes(search.toLowerCase());
});
const lowStockItems = stock.filter((item) => {
    const material = materials.find(
        (m) => m._id === item.item
    );

    return material &&
        item.currentStock <= material.reorderLevel;
});
 return (
    <div className="d-flex min-vh-100">
        <Sidebar />

        <div className="main-content flex-grow-1" style={{ minWidth: 0 }}>
                <Navbar />

                <div className="container-fluid p-4">
                    <h2>Inventory</h2>
                    {lowStockItems.length > 0 && (
    <div className="alert alert-warning mt-3">
        <h6 className="fw-bold">
            <i className="bi bi-exclamation-triangle me-2"></i>
            Low Stock Alert
        </h6>

        {lowStockItems.map((item) => {
            const material = materials.find(
                (m) => m._id === item.item
            );

            return (
                <p className="mb-1" key={item.item}>
                    {material.name}: {item.currentStock} {item.unit}
                    (Reorder level: {material.reorderLevel})
                </p>
            );
        })}
    </div>
)}
                    <p className="text-muted">
                        View current stock of raw materials and products.
                    </p>

                    
{loading ? (
    <p>Loading stock...</p>
) : (
    <div className="card shadow-sm border-0 mt-4">
        <div className="card-body">
            <h5 className="card-title mb-3">Current Stock</h5>

            <div className="table-responsive">
                <input
    type="text"
    className="form-control mb-3"
    placeholder="Search materials..."
    value={search}
    onChange={(e) => setSearch(e.target.value)}
/>
                <table className="table table-hover align-middle">
                    
                    <thead className="table-light">
                        <tr>
                            <th>Material ID</th>
                            <th>Item Type</th>
                            <th>Current Stock</th>
                            <th>Unit</th>
                        </tr>
                    </thead>

                    <tbody>
                        {filteredStock.map((item) => (
                            <tr key={item.item}>
                               <td>
    {materials.find(
        (material) => material._id === item.item
    )?.name || "Unknown Item"}
</td>
                                <td>{item.itemModel}</td>
                                <td className="fw-semibold">
                                    {item.currentStock}
                                </td>
                                <td>{item.unit}</td>
                            </tr>
                        ))}

                        {stock.length === 0 && (
                            <tr>
                                <td colSpan="4" className="text-center text-muted">
                                    No stock records found
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    </div>
)}

                </div>
                  </div>
    </div>
);
}

export default Inventory;
