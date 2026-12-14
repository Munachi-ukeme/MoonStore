import AdminSidebar from "./AdminSidebar";
import styles from "./AdminLayout.module.css";

const AdminLayout = ({ children }) => (
    <div className={styles.layout}>
        <AdminSidebar />
        <main className={styles.content}>
            <div className={styles.inner}>{children}</div>
        </main>
    </div>
);

export default AdminLayout;