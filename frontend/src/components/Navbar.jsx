
import { useNavigate } from "react-router-dom";

function Navbar() {
    const navigate = useNavigate();

    const user = JSON.parse(localStorage.getItem("user"));

    const handleLogout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("user");

        navigate("/login");
    };

    return (
        <nav className="navbar navbar-light bg-white shadow-sm px-3 px-lg-4">

            {/* Navbar title */}
            <span className="navbar-brand mb-0 h5 ms-5 ms-lg-0">
                Admin Panel
            </span>

            {/* User and logout */}
            <div className="d-flex align-items-center gap-2 gap-lg-3">

                <span className="text-muted small">
                    <i className="bi bi-person-circle me-1"></i>
                    {user?.name || "Admin"}
                </span>

                <button
                    className="btn btn-outline-danger btn-sm"
                    onClick={handleLogout}
                >
                    <i className="bi bi-box-arrow-right me-1"></i>
                    <span className="d-none d-sm-inline">Logout</span>
                </button>

            </div>
        </nav>
    );
}

export default Navbar;
