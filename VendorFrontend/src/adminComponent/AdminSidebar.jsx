import { useNavigate } from "react-router-dom";
import { adminLogout } from "../api/api";
import styles from "./AdminSidebar.module.css";

const AdminSidebar = () => {
    const navigate = useNavigate();

    const handleLogout = async () => {
        await adminLogout();
        localStorage.removeItem("moonstore_admin_token");
        navigate("/admin/login");
    };

    return (
        <div className={styles.sidebar}>
            <p className={styles.logo}>MoonStore Admin</p>
            <nav className={styles.nav}>
                <a href="/admin/revenue" className={styles.navLink}>Revenue</a>
                <a href="/admin/sellers" className={styles.navLink}>Sellers</a>
                <a href="/admin/disputes" className={styles.navLink}>Disputes</a>
                <a href="/admin/reports" className={styles.navLink}>Reports</a>
                <a href="/admin/exitsurveys" className={styles.navLink}>Exit Surveys</a>
                <a href="/admin/reviews" className={styles.navLink}>Reviews</a>
            </nav>
            <button className={styles.logoutBtn} onClick={handleLogout}>
                Logout
            </button>
        </div>
    );
};

export default AdminSidebar;