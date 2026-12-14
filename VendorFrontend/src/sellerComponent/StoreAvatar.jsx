import styles from "./StoreAvatar.module.css";

// the store logo, or the first letter of the store name when there is no logo
const StoreAvatar = ({ seller, size }) => {
    const letter = (seller?.businessName || "M").trim().charAt(0).toUpperCase();

    return seller?.logo ? (
        <img
            src={seller.logo}
            alt={seller.businessName || "Store logo"}
            className={size === "small" ? `${styles.avatar} ${styles.small}` : styles.avatar}
        />
    ) : (
        <span className={size === "small" ? `${styles.avatar} ${styles.letter} ${styles.small}` : `${styles.avatar} ${styles.letter}`}>
            {letter}
        </span>
    );
};

export default StoreAvatar;