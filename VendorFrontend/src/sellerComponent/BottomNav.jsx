import { Link, useLocation } from "react-router-dom";
import { IoLockClosed } from "react-icons/io5";
import { useAuth } from "../context/AuthContext";
import { NAV_ITEMS } from "./navItems";
import styles from "./BottomNav.module.css";

// phones only: the main pages are always one tap away
const BottomNav = ({ onLockedClick }) => {
    const { seller } = useAuth();
    const { pathname } = useLocation();

    const isLocked = !seller?.subaccountVerified;

    return (
        <nav className={styles.bar} aria-label="Main">
            {NAV_ITEMS.map((item) => {
                const active = item.isActive(pathname);
                const locked = item.needsPayout && isLocked;
                const Icon = active ? item.ActiveIcon : item.Icon;

                return (
                    <Link
                        key={item.key}
                        to={item.to}
                        className={active ? `${styles.tab} ${styles.activeTab}` : styles.tab}
                        onClick={(e) => {
                            if (locked) {
                                e.preventDefault();
                                onLockedClick();
                            }
                        }}
                    >
                        <span className={styles.iconWrap}>
                            <Icon className={styles.icon} />
                            {locked ? <IoLockClosed className={styles.lock} /> : null}
                        </span>
                        <span className={styles.label}>{item.label}</span>
                    </Link>
                );
            })}
        </nav>
    );
};

export default BottomNav;