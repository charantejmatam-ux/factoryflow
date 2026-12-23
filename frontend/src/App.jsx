
import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";

import AdminDashboard from "./pages/AdminDashboard";
import SalesmanDashboard from "./pages/SalesmanDashboard";
import ProductionDashboard from "./pages/ProductionDashboard";
import AccountantDashboard from "./pages/AccountantDashboard";
import OwnerDashboard from "./pages/OwnerDashboard";
import Orders from "./pages/Orders";
import CreateOrder from "./pages/CreateOrder";
import Products from "./pages/Products";
import Customers from "./pages/Customers";
import RawMaterials from "./pages/RawMaterials";
import Inventory from "./pages/Inventory";
import Purchases from "./pages/Purchases";
import Reports from "./pages/Reports";
import ProtectedRoute from "./components/ProtectedRoute";
import ManageUsers from "./pages/ManageUsers";
function App() {
    return (
        <BrowserRouter>
            <Routes>

                {/* Public Routes */}
                <Route path="/" element={<Navigate to="/login" replace />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />

                {/* Protected Routes */}
                <Route path="/admin" element={
                    <ProtectedRoute allowedRoles={["admin"]}>
                        <AdminDashboard />
                    </ProtectedRoute>
                } />

                <Route path="/salesman" element={
                    <ProtectedRoute allowedRoles={["salesman"]}>
                        <SalesmanDashboard />
                    </ProtectedRoute>
                } />

                <Route path="/production" element={
                    <ProtectedRoute allowedRoles={["production"]}>
                        <ProductionDashboard />
                    </ProtectedRoute>
                } />

                <Route path="/accountant" element={
                    <ProtectedRoute allowedRoles={["accountant"]}>
                        <AccountantDashboard />
                    </ProtectedRoute>
                } />

                <Route path="/owner" element={
                    <ProtectedRoute allowedRoles={["owner"]}>
                        <OwnerDashboard />
                    </ProtectedRoute>
                } />
                <Route
    path="/admin/orders"
    element={
        <ProtectedRoute allowedRoles={["admin"]}>
            <Orders />
        </ProtectedRoute>
    }
/>
<Route
    path="/salesman/create-order"
    element={
        <ProtectedRoute allowedRoles={["salesman"]}>
            <CreateOrder />
        </ProtectedRoute>
    }
/>
<Route path="/admin/products" element={
    <ProtectedRoute allowedRoles={["admin"]}>
        <Products />
    </ProtectedRoute>
} />

<Route
    path="/admin/customers"
    element={
        <ProtectedRoute allowedRoles={["admin"]}>
            <Customers />
        </ProtectedRoute>
    }
/>
<Route path="/admin/raw-materials" element={
    <ProtectedRoute allowedRoles={["admin"]}>
        <RawMaterials />
    </ProtectedRoute>
} />
<Route
    path="/admin/inventory"
    element={
        <ProtectedRoute allowedRoles={["admin"]}>
            <Inventory />
        </ProtectedRoute>
    }
/>
          
          <Route
    path="/admin/purchases"
    element={
        <ProtectedRoute allowedRoles={["admin"]}>
            <Purchases />
        </ProtectedRoute>
    }
/>
<Route path="/admin/production" element={
    <ProtectedRoute allowedRoles={["admin", "production"]}>
        <ProductionDashboard />
    </ProtectedRoute>
} />
<Route path="/admin/reports" element={
    <ProtectedRoute allowedRoles={["admin", "accountant", "owner"]}>
        <Reports />
    </ProtectedRoute>
} />
<Route
    path="/manage-users"
    element={
        <ProtectedRoute allowedRoles={["admin", "owner"]}>
            <ManageUsers />
        </ProtectedRoute>
    }
/>
               {/* Unknown Routes */}
                <Route path="*" element={<Navigate to="/login" replace />} />

            </Routes>
        </BrowserRouter>
    );
}

export default App;
