
import { NavLink } from "react-router-dom";

function Sidebar() {
  const user = JSON.parse(localStorage.getItem("user") || "null");
  const allMenuItems = [
    { name: "Dashboard", path: "/admin", icon: "bi-speedometer2" },
    { name: "Orders", path: "/admin/orders", icon: "bi-cart3" },
    { name: "Products", path: "/admin/products", icon: "bi-box-seam" },
    { name: "Customers", path: "/admin/customers", icon: "bi-people" },
    { name: "Inventory", path: "/admin/inventory", icon: "bi-boxes" },
    { name: "Raw Materials", path: "/admin/raw-materials", icon: "bi-box-seam" },
    { name: "Purchases", path: "/admin/purchases", icon: "bi-bag-plus" },
    { name: "Production", path: "/admin/production", icon: "bi-gear" },
    { name: "Reports", path: "/admin/reports", icon: "bi-file-earmark-bar-graph" },
    { name: "Manage Users", path: "/manage-users", icon: "bi-person-plus" }
];
const menuItems = user?.role === "admin"
    ? allMenuItems
    : user?.role === "owner"
        ? [
            { name: "Reports", path: "/admin/reports", icon: "bi-file-earmark-bar-graph" },
            { name: "Manage Users", path: "/manage-users", icon: "bi-person-plus" }
        ]
        : user?.role === "production"
            ? [{ name: "Production", path: "/production", icon: "bi-gear" }]
            : user?.role === "accountant"
                ? [{ name: "Reports", path: "/admin/reports", icon: "bi-file-earmark-bar-graph" }]
                : [];

    // Reusable menu content
    const sidebarContent = (isOffcanvas = false) => (
        <>
            <h3 className="mb-4">
                <i className="bi bi-buildings me-2"></i>
                FactoryFlow
            </h3>

            <hr />

            <ul className="nav nav-pills flex-column gap-2">
                {menuItems.map((item) => (
                    <li className="nav-item" key={item.name}>
                        <NavLink
                            to={item.path}
                            end={item.path === "/admin"}
                            data-bs-dismiss={isOffcanvas ? "offcanvas" : undefined}
                            className={({ isActive }) =>
                                `nav-link text-white ${
                                    isActive ? "active bg-primary" : ""
                                }`
                            }
                        >
                            <i className={`bi ${item.icon} me-2`}></i>
                            {item.name}
                        </NavLink>
                    </li>
                ))}
            </ul>
        </>
    );

    return (
        <>
            {/* Desktop Sidebar */}
            <div
                className="d-none d-lg-block bg-dark text-white p-3 flex-shrink-0"
                style={{
                    width: "250px",
                    minHeight: "100vh"
                }}
            >
                {sidebarContent()}
            </div>

            {/* Mobile Menu Button */}
            <button
                className="btn btn-blue d-lg-none position-fixed top-0 start-0 m-0"
                type="button"
                data-bs-toggle="offcanvas"
                data-bs-target="#adminSidebar"
                aria-controls="adminSidebar"
                style={{ zIndex: 1045 }}
            >
                <i className="bi bi-list fs-4"></i>
            </button>

            {/* Mobile Offcanvas Sidebar */}
            <div
                className="offcanvas offcanvas-start bg-dark text-white"
                tabIndex="-1"
                id="adminSidebar"
                aria-labelledby="adminSidebarLabel"
                style={{ width: "250px" }}
            >
                <div className="offcanvas-header">
                    <button
                        type="button"
                        className="btn-close btn-close-white ms-auto"
                        data-bs-dismiss="offcanvas"
                        aria-label="Close"
                    ></button>
                </div>

                <div className="offcanvas-body">
                    {sidebarContent(true)}
                </div>
            </div>
        </>
    );
}

export default Sidebar;
