import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { IoLogOutOutline, IoChatbubbleEllipsesOutline, IoChevronDown } from "react-icons/io5";
import { useAuth } from "../context/AuthContext";
import { FEEDBACK_LINK } from "./navItems";
import StoreAvatar from "./StoreAvatar";
import styles from "./Topbar.module.css";

// phones only. On tablet and desktop the sidebar already shows the store and where you are
const Topbar = () => {
    const { seller, logout } = useAuth();
    const navigate = useNavigate();
    const [menuOpen, setMenuOpen] = useState(false);

    // logging out keeps this phone's alerts on, so the seller never misses an order
    const handleLogout = () => {
        logout();
        navigate("/login", { replace: true });
    };

    return (
        <header className={styles.topbar}>
            <button className={styles.storeBtn} onClick={() => setMenuOpen((prev) => !prev)} aria-label="Account menu">
                <StoreAvatar seller={seller} size="small" />
                <span className={styles.storeName}>{seller?.businessName || "My store"}</span>
                <IoChevronDown className={styles.chevron} />
            </button>

            {menuOpen ? (
                <>
                    <div className={styles.backdrop} onClick={() => setMenuOpen(false)} />
                    <div className={styles.menu}>
                        <a
                            href={FEEDBACK_LINK(seller?.businessName)}
                            target="_blank"
                            rel="noreferrer"
                            className={styles.menuItem}
                            onClick={() => setMenuOpen(false)}
                        >
                            <IoChatbubbleEllipsesOutline className={styles.menuIcon} />
                            Share feedback
                        </a>
                        <button className={`${styles.menuItem} ${styles.menuLogout}`} onClick={handleLogout}>
                            <IoLogOutOutline className={styles.menuIcon} />
                            Log out
                        </button>
                    </div>
                </>
            ) : null}
        </header>
    );
};

export default Topbar;