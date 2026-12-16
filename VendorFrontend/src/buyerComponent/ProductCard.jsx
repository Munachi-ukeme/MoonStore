import { useState } from "react";
import { useNavigate } from "react-router-dom";
import styles from "./ProductCard.module.css";

const LOW_STOCK_AT = 5;

const ProductCard = ({ product, slug }) => {
    const navigate = useNavigate();
    const [showOutOfStock, setShowOutOfStock] = useState(false);

    const hasStockTracking = product.stockCount !== undefined && product.stockCount !== null;
    const showLowStockText = hasStockTracking && product.inStock && product.stockCount <= LOW_STOCK_AT;
    const firstImage = product.images && product.images[0] ? product.images[0] : "";
    const secondImage = product.images && product.images[1] ? product.images[1] : "";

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

                    {secondImage ? <img src={secondImage} alt="" className={styles.imageHover} loading="lazy" /> : null}

                    {!product.inStock ? <span className={styles.soldOutBadge}>Sold out</span> : null}
                    {showLowStockText ? <span className={styles.lowStockBadge}>Only {product.stockCount} left</span> : null}
                </div>

                <div className={styles.info}>
                    <p className={styles.name}>{product.name}</p>
                    <p className={styles.price}>₦{Number(product.price).toLocaleString("en-NG")}</p>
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