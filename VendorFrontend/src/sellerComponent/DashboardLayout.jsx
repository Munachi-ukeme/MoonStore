import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Sidebar from "./Sidebar";
import BottomNav from "./BottomNav";
import Topbar from "./Topbar";
import styles from "./DashboardLayout.module.css";

// hideTopbar is used by the order chat page: it gets the full screen on phones
const DashboardLayout = ({ children, hideTopbar }) => {
    const navigate = useNavigate();
    const [showLockedPopup, setShowLockedPopup] = useState(false);

    const openLockedPopup = () => setShowLockedPopup(true);

    return (
        <div className={hideTopbar ? `${styles.layout} ${styles.fullScreen}` : styles.layout}>
            <Sidebar onLockedClick={openLockedPopup} />

            <div className={styles.main}>
                {hideTopbar ? null : <Topbar />}
                <main className={styles.content}>{children}</main>
            </div>

            {hideTopbar ? null : <BottomNav onLockedClick={openLockedPopup} />}

            {showLockedPopup ? (
                <div className={styles.popupOverlay}>
                    <div className={styles.popup}>
                        <h3 className={styles.popupTitle}>Finish your payout setup</h3>
                        <p className={styles.popupText}>
                            You can add products once your payout account is set up. Open Settings and tap "Finish payout setup".
                            If it keeps failing, contact MoonStore support.
                        </p>
                        <div className={styles.popupBtns}>
                            <button className={styles.popupCancel} onClick={() => setShowLockedPopup(false)}>
                                Not now
                            </button>
                            <button
                                className={styles.popupBtn}
                                onClick={() => {
                                    setShowLockedPopup(false);
                                    navigate("/dashboard/settings");
                                }}
                            >
                                Go to Settings
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
};

export default DashboardLayout;