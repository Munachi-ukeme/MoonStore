import SearchBar from "./SearchBar";
import styles from "./Navbar.module.css";

// One header for the whole store: logo and name on the left, the search bar next to it.
// On a phone the search drops to a second row under the logo, still inside the same header.
const Navbar = ({ store, rating, searchTerm, onSearchChange }) => {
    const count = rating && rating.count > 0 ? rating.count : store?.totalReviews || 0;
    const average = rating && rating.count > 0 ? rating.average : store?.averageRating || 0;
    const initial = (store?.businessName || "S").trim().charAt(0).toUpperCase();

    return (
        <header className={styles.navbar}>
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

                <div className={styles.searchBox}>
                    <SearchBar value={searchTerm} onChange={onSearchChange} />
                </div>
            </div>
        </header>
    );
};

export default Navbar;