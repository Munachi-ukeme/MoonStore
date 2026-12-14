import { Link, useLocation, useNavigate } from "react-router-dom";
import { IoLogOutOutline, IoChatbubbleEllipsesOutline, IoLockClosed } from "react-icons/io5";
import { useAuth } from "../context/AuthContext";
import { NAV_ITEMS, FEEDBACK_LINK } from "./navItems";
import StoreAvatar from "./StoreAvatar";
import styles from "./Sidebar.module.css";

// shown on tablet (icons only) and desktop (icons + text). On phones the bottom tab bar is used instead
const Sidebar = ({ onLockedClick }) => {
    const { seller, logout } = useAuth();
    const navigate = useNavigate();
    const { pathname } = useLocation();

    const isLocked = !seller?.subaccountVerified;

    const handleLogout = () => {
        logout();
        navigate("/login", { replace: true });
    };

    return (
        <aside className={styles.sidebar}>
            <div className={styles.brand}>
                <StoreAvatar seller={seller} />
                <div className={styles.brandText}>
                    <p className={styles.businessName}>{seller?.businessName}</p>
                    <p className={styles.brandName}>MoonStore</p>
                </div>
            </div>

            <nav className={styles.nav}>
                {NAV_ITEMS.map((item) => {
                    const active = item.isActive(pathname);
                    const locked = item.needsPayout && isLocked;
                    const Icon = active ? item.ActiveIcon : item.Icon;

                    return (
                        <Link
                            key={item.key}
                            to={item.to}
                            title={item.label}
                            className={active ? `${styles.link} ${styles.activeLink}` : styles.link}
                            onClick={(e) => {
                                if (locked) {
                                    e.preventDefault();
                                    onLockedClick();
                                }
                            }}
                        >
                            <Icon className={styles.icon} />
                            <span className={styles.label}>{item.label}</span>
                            {locked ? <IoLockClosed className={styles.lock} /> : null}
                        </Link>
                    );
                })}
            </nav>

            <div className={styles.bottom}>
                <a
                    href={FEEDBACK_LINK(seller?.businessName)}
                    target="_blank"
                    rel="noreferrer"
                    title="Share feedback"
                    className={styles.link}
                >
                    <IoChatbubbleEllipsesOutline className={styles.icon} />
                    <span className={styles.label}>Share feedback</span>
                </a>

                <button className={`${styles.link} ${styles.logout}`} onClick={handleLogout} title="Log out">
                    <IoLogOutOutline className={styles.icon} />
                    <span className={styles.label}>Log out</span>
                </button>
            </div>
        </aside>
    );
};

export default Sidebar;