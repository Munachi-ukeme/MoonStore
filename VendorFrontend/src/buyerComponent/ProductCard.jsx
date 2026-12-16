import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { IoStar, IoStarHalf, IoStarOutline } from "react-icons/io5";
import styles from "./ProductCard.module.css";

const LOW_STOCK_AT = 5;

// five small stars: full, half or empty, worked out from the average rating
const Stars = ({ value }) => {
    const rounded = Math.round(Number(value) * 2) / 2;

    return (
        <span className={styles.stars} aria-hidden="true">
            {[1, 2, 3, 4, 5].map((n) => {
                if (rounded >= n) return <IoStar key={n} />;
                if (rounded >= n - 0.5) return <IoStarHalf key={n} />;
                return <IoStarOutline key={n} />;
            })}
        </span>
    );
};

const ProductCard = ({ product, slug }) => {
    const navigate = useNavigate();
    const [showOutOfStock, setShowOutOfStock] = useState(false);

    const hasStockTracking = product.stockCount !== undefined && product.stockCount !== null;
    const showLowStockText = hasStockTracking && product.inStock && product.stockCount <= LOW_STOCK_AT;
    const firstImage = product.images && product.images[0] ? product.images[0] : "";
    const reviewCount = product.totalReviews || 0;

    const handleClick = () => {
        if (!product.inStock) {
            setShowOutOfStock(true);
            setTimeout(() => setShowOutOfStock(false), 2000);
            return;
        }
        navigate(`/${slug}/${product.slug}`);
    };

    const handleKeyDown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleClick();
        }
    };

    return (
        <>
            <article
                className={product.inStock ? styles.card : `${styles.card} ${styles.soldOut}`}
                role="link"
                tabIndex={0}
                onClick={handleClick}
                onKeyDown={handleKeyDown}
            >
                <div className={styles.imageWrapper}>
                    {firstImage ? (
                        <img src={firstImage} alt={product.name} className={styles.image} loading="lazy" />
                    ) : (
                        <div className={styles.noImage}>No image</div>
                    )}

                    {!product.inStock ? <span className={styles.soldOutBadge}>Sold out</span> : null}
                </div>

                <div className={styles.info}>
                    <p className={styles.name}>{product.name}</p>
                    <p className={styles.price}>₦{Number(product.price).toLocaleString("en-NG")}</p>

                    {reviewCount > 0 ? (
                        <div className={styles.ratingRow}>
                            <Stars value={product.averageRating} />
                            <span className={styles.reviewCount}>({reviewCount})</span>
                        </div>
                    ) : null}

                    {showLowStockText ? <p className={styles.lowStock}>Only {product.stockCount} left</p> : null}
                </div>
            </article>

            {showOutOfStock ? (
                <div className={styles.outOfStockPopup} role="status">
                    <p className={styles.outOfStockText}>Out of stock. Check back later</p>
                </div>
            ) : null}
        </>
    );
};

export default ProductCard;