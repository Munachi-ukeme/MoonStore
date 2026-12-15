import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { adminLogin } from "../api/api";
import styles from "./AdminLoginPage.module.css";

const AdminLoginPage = () => {
    const navigate = useNavigate();
    const [passkey, setPasskey] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleLogin = async (e) => {
        e.preventDefault();

        if (!passkey.trim()) {
            setError("Enter the admin passkey");
            return;
        }
        setLoading(true);
        setError("");

        const data = await adminLogin(passkey.trim());

        if (data?.error || !data?.token) {
            setError(data?.error || "Login failed. Please try again.");
            setLoading(false);
            return;
        }

        localStorage.setItem("moonstore_admin_token", data.token);
        navigate("/admin/revenue");
    };

    return (
        <div className={styles.page}>
            <form className={styles.card} onSubmit={handleLogin}>
                <h1 className={styles.title}>Admin login</h1>
                <p className={styles.subtitle}>MoonStore team only</p>

                <input
                    type="password"
                    className={styles.input}
                    placeholder="Admin passkey"
                    autoComplete="current-password"
                    value={passkey}
                    onChange={(e) => setPasskey(e.target.value)}
                />

                {error ? <p className={styles.error}>{error}</p> : null}

                <button type="submit" className={styles.loginBtn} disabled={loading}>
                    {loading ? "Checking..." : "Log in"}
                </button>
            </form>
        </div>
    );
};

export default AdminLoginPage;