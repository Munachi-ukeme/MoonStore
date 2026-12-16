import ProductCard from "./ProductCard";
import styles from "./ProductGrid.module.css";

const ProductGrid = ({ products = [], slug }) => {
    if (products.length === 0) {
        return (
            <div className={styles.empty}>
                <p className={styles.emptyTitle}>No products found</p>
                <p className={styles.emptyText}>Try another category or a different search.</p>
            </div>
        );
    }

    return (
        <div className={styles.grid}>
            {products.map((product) => (
                <ProductCard key={product._id} product={product} slug={slug} />
            ))}
        </div>
    );
};

export default ProductGrid;