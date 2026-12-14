import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { IoLogOutOutline, IoChatbubbleEllipsesOutline } from "react-icons/io5";
import { useAuth } from "../context/AuthContext";
import { getPageTitle, FEEDBACK_LINK } from "./navItems";
import StoreAvatar from "./StoreAvatar";
import styles from "./Topbar.module.css";

const Topbar = () => {
    const { seller, logout } = useAuth();
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const [menuOpen, setMenuOpen] = useState(false);

    const handleLogout = () => {
        logout();
        navigate("/login", { replace: true });
    };

    return (
        <header className={styles.topbar}>
            <h1 className={styles.title}>{getPageTitle(pathname)}</h1>

            {/* phones only: the sidebar has these on bigger screens */}
            <div className={styles.account}>
                <button
                    className={styles.avatarBtn}
                    onClick={() => setMenuOpen((prev) => !prev)}
                    aria-label="Account menu"
                >
                    <StoreAvatar seller={seller} size="small" />
                </button>

                {menuOpen ? (
                    <>
                        <div className={styles.backdrop} onClick={() => setMenuOpen(false)} />
                        <div className={styles.menu}>
                            <p className={styles.menuName}>{seller?.businessName}</p>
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
            </div>
        </header>
    );
};

export default Topbar;