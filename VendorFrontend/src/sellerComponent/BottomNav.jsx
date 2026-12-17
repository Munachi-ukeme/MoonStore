import { Link, useLocation } from "react-router-dom";
import { NAV_ITEMS } from "./navItems";
import styles from "./BottomNav.module.css";

// phones only: the main pages are always one tap away
const BottomNav = () => {
    const { pathname } = useLocation();

    return (
        <nav className={styles.bar} aria-label="Main">
            {NAV_ITEMS.map((item) => {
                const active = item.isActive(pathname);
                const Icon = active ? item.ActiveIcon : item.Icon;

                return (
                    <Link
                        key={item.key}
                        to={item.to}
                        className={active ? `${styles.tab} ${styles.activeTab}` : styles.tab}
                    >
                        <span className={styles.iconWrap}>
                            <Icon className={styles.icon} />
                        </span>
                        <span className={styles.label}>{item.label}</span>
                    </Link>
                );
            })}
        </nav>
    );
};

export default BottomNav;