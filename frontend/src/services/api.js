
import axios from "axios";

const API = axios.create({
    baseURL: "http://localhost:5000/api"
});

// Automatically attach JWT token to every API request
API.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");

    console.log("Interceptor is running");
    console.log("Token found:", !!token);

    if (token) {
       config.headers.set("Authorization", `Bearer ${token}`);
    }

    console.log("Request headers:", config.headers);
console.log("Authorization:", config.headers.get("Authorization"));
    return config;
});

export default API;
