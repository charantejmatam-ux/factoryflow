
import React, { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import API from "../services/api";



function Login() {

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
const navigate = useNavigate();
  const handleLogin = async (e) => {
    e.preventDefault();

    try {
        const response = await API.post("/auth/login", {
            email,
            password
        });

        localStorage.setItem("token", response.data.token);
        localStorage.setItem("user", JSON.stringify(response.data.user));

        // Test protected API
        const profileResponse = await API.get("/profile");

        console.log("Profile Response:", profileResponse.data);

       
const role = response.data.user.role;

if (role === "admin") {
    navigate("/admin");
}
else if (role === "salesman") {
    navigate("/salesman");
}
else if (role === "production") {
    navigate("/production");
}
else if (role === "accountant") {
    navigate("/accountant");
}
else if (role === "owner") {
    navigate("/owner");
}
else {
    alert("Invalid user role");
}


    } catch (error) {
        alert(
            error.response?.data?.message ||
            "Something went wrong"
        );
    }
};

    return (
        
        <div className="container mt-5">
            
            <div className="row justify-content-center">
                <div className="col-md-5">

                    <div className="card shadow p-4">

                        <h2 className="text-center mb-4">
                            FactoryFlow
                        </h2>

                        <h5 className="text-center mb-4">
                            Login to your account
                        </h5>

                        <form onSubmit={handleLogin}>

                            <div className="mb-3">
                                <label className="form-label">
                                    Email
                                </label>

                                <input
                                    type="email"
                                    className="form-control"
                                    placeholder="Enter email"
                                    value={email}
                                    onChange={(e) =>
                                        setEmail(e.target.value)
                                    }
                                    required
                                />
                            </div>

                            <div className="mb-3">
                                <label className="form-label">
                                    Password
                                </label>

                                <input
                                    type="password"
                                    className="form-control"
                                    placeholder="Enter password"
                                    value={password}
                                    onChange={(e) =>
                                        setPassword(e.target.value)
                                    }
                                    required
                                />
                            </div>
                                    <p className="text-center mt-3">
    Don't have an account? <Link to="/register">Register</Link>
</p>
                            <button
                                type="submit"
                                className="btn btn-primary w-100"
                            >
                                Login
                            </button>

                        </form>

                    </div>

                </div>
            </div>
        </div>
    );
}

export default Login;