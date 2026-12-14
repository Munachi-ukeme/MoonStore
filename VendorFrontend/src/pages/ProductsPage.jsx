import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { getCategories, getProducts } from "../api/api";
import ProductForm from "../sellerComponent/ProductForm";
import ProductTable from "../sellerComponent/ProductTable";
import CategoryManager from "../sellerComponent/CategoryManager";
import styles from "./ProductsPage.module.css";

const TIP_KEY = "moonstore_tip_dismissed_at";
const TIP_HIDE_MS = 24 * 60 * 60 * 1000;

const readTipDismissed = () => {
    try {
        const dismissedAt = localStorage.getItem(TIP_KEY);
        if (!dismissedAt) return false;

        if (Date.now() - parseInt(dismissedAt, 10) > TIP_HIDE_MS) {
            localStorage.removeItem(TIP_KEY);
            return false;
        }
        return true;
    } catch {
        return false;
    }
};

const categoryOf = (product) => product.categoryId?._id || product.categoryId || "";

function ProductsPage() {
    const { seller } = useAuth();
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [activeCategory, setActiveCategory] = useState("all");
    const [search, setSearch] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [showCategories, setShowCategories] = useState(false);
    const [editingProduct, setEditingProduct] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [tipDismissed, setTipDismissed] = useState(readTipDismissed);

    const loadData = async () => {
        setError("");
        setLoading(true);

        const [productsData, categoriesData] = await Promise.all([getProducts(), getCategories()]);

        if (productsData.error) {
            setError(productsData.error);
            setLoading(false);
            return;
        }

        setProducts(productsData);
        setCategories(Array.isArray(categoriesData) ? categoriesData : []);
        setLoading(false);
    };

    useEffect(() => {
        loadData();
    }, []);

    // the page behind a form or popup should not scroll
    useEffect(() => {
        document.body.style.overflow = showForm || showCategories ? "hidden" : "";
        return () => {
            document.body.style.overflow = "";
        };
    }, [showForm, showCategories]);

    const handleDismissTip = () => {
        try {
            localStorage.setItem(TIP_KEY, Date.now().toString());
        } catch {
            // the tip simply comes back next time
        }
        setTipDismissed(true);
    };

    const handleAddClick = () => {
        setEditingProduct(null);
        setShowForm(true);
    };

    const handleEditClick = (product) => {
        setEditingProduct(product);
        setShowForm(true);
    };

    const handleCloseForm = () => {
        setEditingProduct(null);
        setShowForm(false);
    };

    const handleSaved = (savedProduct) => {
        if (editingProduct) {
            setProducts(products.map((p) => (p._id === savedProduct._id ? savedProduct : p)));
        } else {
            setProducts([savedProduct, ...products]);
        }
        handleCloseForm();
    };

    const handleDeleted = (deleteId) => {
        setProducts(products.filter((p) => p._id !== deleteId));
    };

    const handleStockToggle = (productId, newStockStatus) => {
        setProducts(products.map((p) => (p._id === productId ? { ...p, inStock: newStockStatus } : p)));
    };

    const handleCategoriesChange = (list) => {
        setCategories(list);

        if (activeCategory !== "all" && !list.some((cat) => cat._id === activeCategory)) {
            setActiveCategory("all");
        }
    };

    const counts = {};
    products.forEach((product) => {
        const id = categoryOf(product);
        counts[id] = (counts[id] || 0) + 1;
    });

    const searchText = search.trim().toLowerCase();
    const visibleProducts = products.filter((product) => {
        const inCategory = activeCategory === "all" || categoryOf(product) === activeCategory;
        const matchesSearch = !searchText || product.name.toLowerCase().includes(searchText);
        return inCategory && matchesSearch;
    });

    return (
        <div className={styles.container}>
            {!tipDismissed ? (
                <div className={styles.tipCard}>
                    <div className={styles.tipText}>
                        <p className={styles.tipTitle}>Sell more with your links</p>
                        <p className={styles.tipLine}>
                            Add the product link to every product you post on Instagram or WhatsApp, so buyers order directly from your store.
                        </p>
                        <p className={styles.tipLine}>Turn on email notifications in Settings so you never miss an order.</p>
                    </div>
                    <button className={styles.tipClose} onClick={handleDismissTip} aria-label="Hide tip">
                        ✕
                    </button>
                </div>
            ) : null}

            <div className={styles.toolbar}>
                <input
                    type="search"
                    className={styles.search}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search products"
                />
                <button className={styles.addBtn} onClick={handleAddClick}>
                    + Add product
                </button>
            </div>

            <div className={styles.chips}>
                <button
                    className={activeCategory === "all" ? `${styles.chip} ${styles.chipOn}` : styles.chip}
                    onClick={() => setActiveCategory("all")}
                >
                    All ({products.length})
                </button>

                {categories.map((cat) => (
                    <button
                        key={cat._id}
                        className={activeCategory === cat._id ? `${styles.chip} ${styles.chipOn}` : styles.chip}
                        onClick={() => setActiveCategory(cat._id)}
                    >
                        {cat.name} ({counts[cat._id] || 0})
                    </button>
                ))}

                <button className={styles.manageChip} onClick={() => setShowCategories(true)}>
                    {categories.length === 0 ? "+ Add a category" : "Manage categories"}
                </button>
            </div>

            {error ? (
                <div className={styles.errorBox}>
                    <p className={styles.errorText}>{error}</p>
                    <button className={styles.retryBtn} onClick={loadData}>
                        Try again
                    </button>
                </div>
            ) : null}

            {loading ? <p className={styles.note}>Loading your products...</p> : null}

            {!loading && !error && products.length === 0 ? (
                <div className={styles.empty}>
                    <p className={styles.emptyTitle}>Add your first product</p>
                    <p className={styles.note}>Clear photos and the right price help buyers trust your store.</p>
                    <button className={styles.addBtn} onClick={handleAddClick}>
                        + Add product
                    </button>
                </div>
            ) : null}

            {!loading && products.length > 0 && visibleProducts.length === 0 ? (
                <p className={styles.note}>No products match. Try another category or search.</p>
            ) : null}

            {!loading && visibleProducts.length > 0 ? (
                <ProductTable
                    products={visibleProducts}
                    categories={categories}
                    onEdit={handleEditClick}
                    onDeleted={handleDeleted}
                    onStockToggle={handleStockToggle}
                    sellerSlug={seller?.slug}
                />
            ) : null}

            {showForm ? (
                <div className={styles.panelOverlay}>
                    <div className={styles.panel}>
                        <ProductForm
                            editingProduct={editingProduct}
                            categories={categories}
                            onCategoryCreated={(cat) => setCategories([cat, ...categories])}
                            onSaved={handleSaved}
                            onCancel={handleCloseForm}
                        />
                    </div>
                </div>
            ) : null}

            {showCategories ? (
                <div className={styles.sheetOverlay}>
                    <div className={styles.sheet}>
                        <div className={styles.sheetHeader}>
                            <h3 className={styles.sheetTitle}>Categories</h3>
                            <button className={styles.sheetClose} onClick={() => setShowCategories(false)} aria-label="Close">
                                ✕
                            </button>
                        </div>
                        <div className={styles.sheetBody}>
                            <CategoryManager categories={categories} counts={counts} onChange={handleCategoriesChange} />
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
}

export default ProductsPage;