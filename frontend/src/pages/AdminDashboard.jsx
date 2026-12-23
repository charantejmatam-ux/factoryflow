
import Sidebar from "../components/Sidebar";
import Navbar from "../components/Navbar";

function AdminDashboard() {
    return (
        <div className="d-flex">

            {/* Sidebar */}
            <Sidebar />

            {/* Main Content */}
            <div className="flex-grow-1 bg-light">

                {/* Top Navbar */}
                <Navbar />

                {/* Dashboard Content */}
                <div className="container-fluid p-4">
                    <h2 className="mb-4">
                        Dashboard Overview
                    </h2>

                    <div className="row g-4">

                        <div className="col-md-3">
                            <div className="card shadow-sm border-0 p-3">
                                <h6 className="text-muted">
                                    Total Orders
                                </h6>
                                <h2>25</h2>
                            </div>
                        </div>

                        <div className="col-md-3">
                            <div className="card shadow-sm border-0 p-3">
                                <h6 className="text-muted">
                                    Total Products
                                </h6>
                                <h2>12</h2>
                            </div>
                        </div>

                        <div className="col-md-3">
                            <div className="card shadow-sm border-0 p-3">
                                <h6 className="text-muted">
                                    Pending Orders
                                </h6>
                                <h2>8</h2>
                            </div>
                        </div>

                        <div className="col-md-3">
                            <div className="card shadow-sm border-0 p-3">
                                <h6 className="text-muted">
                                    Low Stock Items
                                </h6>
                                <h2>3</h2>
                            </div>
                        </div>

                    </div>

                </div>
            </div>
        </div>
    );
}

export default AdminDashboard;
