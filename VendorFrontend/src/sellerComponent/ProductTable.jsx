import { useState } from "react";
import { deleteProduct, updateProduct } from "../api/api";
import styles from "./ProductTable.module.css";

const naira = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

const ProductTable = ({ products, categories, onEdit, onDeleted, onStockToggle, sellerSlug }) => {
    const [toDelete, setToDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [togglingId, setTogglingId] = useState(null);
    const [copiedId, setCopiedId] = useState(null);
    const [message, setMessage] = useState(null);

    const getCategoryName = (categoryId) => {
        const id = categoryId?._id || categoryId;
        const category = categories.find((cat) => cat._id === id);
        return category ? category.name : "Uncategorized";
    };

    const handleCopyLink = async (product) => {
        const link = `https://moonstore.ng/${sellerSlug}/${product.slug}`;

        try {
            await navigator.clipboard.writeText(link);
            setCopiedId(product._id);
            setTimeout(() => setCopiedId(null), 2000);
        } catch {
            setMessage({ title: "Could not copy", text: `Please copy the link yourself: ${link}` });
        }
    };

    const handleConfirmDelete = async () => {
        setDeleting(true);
        const data = await deleteProduct(toDelete._id);
        setDeleting(false);

        if (data.error) {
            setToDelete(null);
            setMessage({ title: "Product not deleted", text: data.error });
            return;
        }

        const deletedId = toDelete._id;
        setToDelete(null);
        onDeleted(deletedId);
    };

    const handleStockToggle = async (product) => {
        setTogglingId(product._id);

        const formData = new FormData();
        formData.append("inStock", !product.inStock);
        const data = await updateProduct(product._id, formData);

        setTogglingId(null);

        if (data.error) {
            setMessage({ title: "Stock not changed", text: data.error });
            return;
        }

        onStockToggle(product._id, !product.inStock);
    };

    return (
        <div className={styles.container}>
            <div className={styles.grid}>
                {products.map((product) => {
                    const cover = product.images && product.images[0] ? product.images[0] : "";
                    const tracksStock = typeof product.stockCount === "number";
                    const lowStock = tracksStock && product.stockCount > 0 && product.stockCount <= 3;

                    return (
                        <div key={product._id} className={styles.card}>
                            <div className={styles.imageWrap}>
                                {cover ? (
                                    <img
                                        src={cover}
                                        alt={product.name}
                                        className={product.inStock ? styles.image : `${styles.image} ${styles.imageDim}`}
                                        loading="lazy"
                                    />
                                ) : (
                                    <div className={styles.noImage}>No photo</div>
                                )}

                                <button className={styles.copyBtn} onClick={() => handleCopyLink(product)}>
                                    {copiedId === product._id ? "Copied" : "Copy link"}
                                </button>
                            </div>

                            <div className={styles.body}>
                                <p className={styles.name}>{product.name}</p>
                                <p className={styles.price}>{naira(product.price)}</p>
                                <p className={styles.meta}>
                                    {getCategoryName(product.categoryId)}
                                    {tracksStock ? (
                                        <span className={lowStock ? styles.lowStock : styles.stockCount}>
                                            {` · ${product.stockCount} in stock`}
                                        </span>
                                    ) : null}
                                </p>

                                <button
                                    className={product.inStock ? `${styles.stockBtn} ${styles.stockOn}` : `${styles.stockBtn} ${styles.stockOff}`}
                                    onClick={() => handleStockToggle(product)}
                                    disabled={togglingId === product._id}
                                >
                                    <span className={styles.dot} />
                                    {product.inStock ? "In stock" : "Sold out"}
                                </button>

                                <div className={styles.actions}>
                                    <button className={styles.editBtn} onClick={() => onEdit(product)}>
                                        Edit
                                    </button>
                                    <button className={styles.deleteBtn} onClick={() => setToDelete(product)}>
                                        Delete
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {toDelete ? (
                <div className={styles.overlay}>
                    <div className={styles.popup}>
                        <h3 className={styles.popupTitle}>Delete this product?</h3>
                        <p className={styles.popupText}>
                            <strong>{toDelete.name}</strong> will be removed from your store. This cannot be undone.
                        </p>
                        <div className={styles.popupButtons}>
                            <button className={styles.cancelBtn} onClick={() => setToDelete(null)}>
                                Keep it
                            </button>
                            <button className={styles.confirmBtn} onClick={handleConfirmDelete} disabled={deleting}>
                                {deleting ? "Deleting..." : "Yes, delete"}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

            {message ? (
                <div className={styles.overlay}>
                    <div className={styles.popup}>
                        <h3 className={styles.popupTitle}>{message.title}</h3>
                        <p className={styles.popupText}>{message.text}</p>
                        <button className={styles.okBtn} onClick={() => setMessage(null)}>
                            OK
                        </button>
                    </div>
                </div>
            ) : null}
        </div>
    );
};

export default ProductTable;