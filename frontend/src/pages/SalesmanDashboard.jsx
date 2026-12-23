import { useNavigate } from "react-router-dom";



function SalesmanDashboard() {
    const navigate = useNavigate();
    return (
        <div className="container mt-5">
            <h1>Salesman Dashboard</h1>
            <p>Welcome to FactoryFlow Salesman Panel</p>
       
        <button
    className="btn btn-primary"
    onClick={() => navigate("/salesman/create-order")}
>
    <i className="bi bi-plus-circle me-2"></i>
    Create New Order
</button></div>
    );
}

export default SalesmanDashboard;