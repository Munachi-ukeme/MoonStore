import styles from "./Navbar.module.css";

// rating is optional. When it is missing, the rating saved on the store is used
const Navbar = ({ store, rating }) => {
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
                        {store?.tagline ? <p className={styles.tagline}>{store.tagline}</p> : null}
                    </div>
                </div>

                {count > 0 ? (
                    <span className={styles.ratingBadge}>
                        ★ {Number(average).toFixed(1)}
                        <span className={styles.ratingCount}> ({count})</span>
                    </span>
                ) : null}
            </div>
        </header>
    );
};

export default Navbar;