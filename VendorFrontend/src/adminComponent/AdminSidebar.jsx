import { NavLink, useNavigate } from "react-router-dom";
import {
    IoCashOutline,
    IoStorefrontOutline,
    IoWarningOutline,
    IoFlagOutline,
    IoDocumentTextOutline,
    IoStarOutline,
    IoLogOutOutline,
    IoStatsChartOutline,
    IoShieldCheckmarkOutline,
} from "react-icons/io5";
import { adminLogout } from "../api/api";
import styles from "./AdminSidebar.module.css";

const LINKS = [
    { to: "/admin/revenue", label: "Revenue", Icon: IoCashOutline },
    { to: "/admin/insights", label: "Insights", Icon: IoStatsChartOutline },
    { to: "/admin/sellers", label: "Sellers", Icon: IoStorefrontOutline },
    { to: "/admin/disputes", label: "Disputes", Icon: IoWarningOutline },
    { to: "/admin/reports", label: "Reports", Icon: IoFlagOutline },
    { to: "/admin/privacy", label: "Privacy", Icon: IoShieldCheckmarkOutline },
    { to: "/admin/exitsurveys", label: "Exit Surveys", Icon: IoDocumentTextOutline },
    { to: "/admin/reviews", label: "Reviews", Icon: IoStarOutline },
];

const AdminSidebar = () => {
    const navigate = useNavigate();

    const handleLogout = async () => {
        await adminLogout();
        localStorage.removeItem("moonstore_admin_token");
        navigate("/admin/login");
    };

    return (
        <aside className={styles.sidebar}>
            <div className={styles.brand}>
                <span className={styles.mark}>M</span>
                <span className={styles.brandName}>MoonStore Admin</span>
            </div>

            <nav className={styles.nav}>
                {LINKS.map(({ to, label, Icon }) => (
                    <NavLink
                        key={to}
                        to={to}
                        title={label}
                        className={({ isActive }) => (isActive ? `${styles.link} ${styles.linkActive}` : styles.link)}
                    >
                        <Icon className={styles.icon} />
                        <span className={styles.label}>{label}</span>
                    </NavLink>
                ))}
            </nav>

            <button className={styles.logout} onClick={handleLogout} title="Log out">
                <IoLogOutOutline className={styles.icon} />
                <span className={styles.label}>Log out</span>
            </button>
        </aside>
    );
};

export default AdminSidebar;