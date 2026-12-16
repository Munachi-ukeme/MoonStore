import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { IoSearchOutline } from "react-icons/io5";
import SearchBar from "./SearchBar";
import styles from "./Navbar.module.css";

// One header for the whole store: logo and name on the left, the search bar next to it.
// Store page: the search filters as the buyer types (searchTerm and onSearchChange are passed in).
// Other pages, such as a product page: the buyer types and presses Search, and goes to the store with that search.
// compact: on a phone the header is one slim row that scrolls away, and a search icon opens the search bar.
const Navbar = ({ store, rating, searchTerm, onSearchChange, compact = false }) => {
    const navigate = useNavigate();
    const params = useParams();
    const [localTerm, setLocalTerm] = useState("");
    const [searchOpen, setSearchOpen] = useState(false);

    const count = rating && rating.count > 0 ? rating.count : store?.totalReviews || 0;
    const average = rating && rating.count > 0 ? rating.average : store?.averageRating || 0;
    const initial = (store?.businessName || "S").trim().charAt(0).toUpperCase();

    const isLive = typeof onSearchChange === "function";

    const handleSubmit = () => {
        const term = localTerm.trim();
        const slug = store?.slug || params.slug;
        if (!term || !slug) return;

        navigate(`/${slug}?search=${encodeURIComponent(term)}`);
    };

    return (
        <header className={compact ? `${styles.navbar} ${styles.compact}` : styles.navbar}>
            <div className={styles.inner}>
                <div className={styles.brand}>
                    {store?.logo ? (
                        <img src={store.logo} alt={store?.businessName} className={styles.logo} />
                    ) : (
                        <span className={styles.logoFallback}>{initial}</span>
                    )}

                    <div className={styles.brandInfo}>
                        <h1 className={styles.businessName}>{store?.businessName}</h1>
                        {count > 0 ? (
                            <p className={styles.rating}>
                                <span className={styles.star}>★</span> {Number(average).toFixed(1)}
                                <span className={styles.ratingCount}> ({count})</span>
                            </p>
                        ) : null}
                    </div>
                </div>

                {compact ? (
                    <button
                        type="button"
                        className={styles.searchToggle}
                        onClick={() => setSearchOpen((open) => !open)}
                        aria-label="Search products"
                        aria-expanded={searchOpen}
                    >
                        <IoSearchOutline />
                    </button>
                ) : null}

                <div className={searchOpen ? `${styles.searchBox} ${styles.searchOpen}` : styles.searchBox}>
                    <SearchBar
                        value={isLive ? searchTerm : localTerm}
                        onChange={isLive ? onSearchChange : setLocalTerm}
                        onSubmit={isLive ? undefined : handleSubmit}
                        autoFocus={compact && searchOpen}
                    />
                </div>
            </div>
        </header>
    );
};

export default Navbar;