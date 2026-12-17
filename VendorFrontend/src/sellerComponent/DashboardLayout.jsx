import Sidebar from "./Sidebar";
import BottomNav from "./BottomNav";
import Topbar from "./Topbar";
import styles from "./DashboardLayout.module.css";

// hideTopbar is used by the order chat page: it gets the full screen on phones
const DashboardLayout = ({ children, hideTopbar }) => {
    return (
        <div className={hideTopbar ? `${styles.layout} ${styles.fullScreen}` : styles.layout}>
            <Sidebar />

            <div className={styles.main}>
                {hideTopbar ? null : <Topbar />}
                <main className={styles.content}>{children}</main>
            </div>

            {hideTopbar ? null : <BottomNav />}
        </div>
    );
};

export default DashboardLayout;