import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { getStore, trackStoreVisit, getStoreReviewSummary } from "../api/api";
import { getOrCreateSessionId, getSavedEmail, wasPopupDismissed } from "../utils/session";
import Navbar from "../buyerComponent/Navbar";
import PreviewBanner from "../pages/PreviewBanner";
import HeroSection from "../buyerComponent/HeroSection";
import CategoryTabs from "../buyerComponent/CategoryTabs";
import ProductGrid from "../buyerComponent/ProductGrid";
import Footer from "../buyerComponent/Footer";
import StoreBottomNav from "../buyerComponent/StoreBottomNav";
import EmailCapturePopup from "../buyerComponent/EmailCapturePopup";
import OrderTray from "../buyerComponent/OrderTray";
import styles from "./StorePage.module.css";

// a saved copy of the store is reused for 3 minutes, so repeat visits open instantly
const CACHE_TTL = 3 * 60 * 1000;
const getCacheKey = (slug) => `moonstore_store_${slug}`;

const SKELETON_CARDS = [1, 2, 3, 4, 5, 6];

const categoryIdOf = (product) =>
    typeof product.categoryId === "object" && product.categoryId !== null ? product.categoryId._id : product.categoryId;

const StorePage = () => {
    const { slug } = useParams();
    const [searchParams] = useSearchParams();
    const [store, setStore] = useState(null);
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [errorStatus, setErrorStatus] = useState(null);
    const [errorCode, setErrorCode] = useState(null);
    const [showEmailPopup, setShowEmailPopup] = useState(false);
    const [activeCategory, setActiveCategory] = useState("all");
    // a search sent from another page (for example a product page) arrives as ?search=word
    const [searchTerm, setSearchTerm] = useState(() => (searchParams.get("search") || "").slice(0, 100));
    const [storeRating, setStoreRating] = useState({ average: 0, count: 0 });

    const loadStore = useCallback(async () => {
        setError(null);
        setErrorCode(null);
        setLoading(true);

        try {
            const cached = localStorage.getItem(getCacheKey(slug));
            if (cached) {
                const { data, timestamp } = JSON.parse(cached);
                if (Date.now() - timestamp < CACHE_TTL) {
                    setStore(data.store);
                    setProducts(data.products);
                    setCategories(data.categories);
                    setLoading(false);
                    return;
                }
            }
        } catch {
            // ignore
        }

        const data = await getStore(slug);

        if (data.error) {
            setError(data.error);
            setErrorStatus(data.status);
            setErrorCode(data.code || null);
            setLoading(false);
            return;
        }

        // a seller's own preview is never saved, so it cannot linger after the store opens
        if (!data.store?.preview) {
            try {
                localStorage.setItem(getCacheKey(slug), JSON.stringify({ data, timestamp: Date.now() }));
            } catch {
                // ignore
            }
        }

        setStore(data.store);
        setProducts(data.products);
        setCategories(data.categories);
        setLoading(false);

        // the owner looking at their own preview is not a visit
        if (data.store && data.store._id && !data.store.preview) {
            trackStoreVisit({
                sellerId: data.store._id,
                sessionId: getOrCreateSessionId(),
                referrer: document.referrer || "",
            });
        }
    }, [slug]);

    useEffect(() => {
        loadStore();
    }, [loadStore]);

    useEffect(() => {
        if (!store?._id) return;

        const loadRating = async () => {
            const data = await getStoreReviewSummary(store._id);
            if (!data.error) {
                setStoreRating({ average: data.averageRating, count: data.totalReviews });
            }
        };

        loadRating();
    }, [store?._id]);

    useEffect(() => {
        const alreadySaved = getSavedEmail();
        const dismissed = wasPopupDismissed();
        if (alreadySaved || dismissed) return;
        const timer = setTimeout(() => {
            setShowEmailPopup(true);
        }, 3000);
        return () => clearTimeout(timer);
    }, []);

    // choosing a category clears the search, and typing in the search shows every category
    const handleSelectCategory = (categoryId) => {
        setActiveCategory(categoryId);
        setSearchTerm("");
    };

    const handleSearchChange = (value) => {
        setSearchTerm(value);
        if (value.trim() !== "") setActiveCategory("all");
    };

    // worked out from the products, the category and the search, so there is no second copy to keep in step
    const visibleProducts = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();

        if (term) {
            return products.filter(
                (product) =>
                    product.name?.toLowerCase().includes(term) || product.description?.toLowerCase().includes(term)
            );
        }

        if (activeCategory === "all") return products;

        return products.filter((product) => categoryIdOf(product) === activeCategory);
    }, [products, activeCategory, searchTerm]);

    if (loading) {
        return (
            <div className={styles.skeletonPage}>
                <div className={styles.skeletonNav} />
                <div className={styles.skeletonContent}>
                    <div className={styles.skeletonBanner} />
                    <div className={styles.skeletonGrid}>
                        {SKELETON_CARDS.map((n) => (
                            <div key={n} className={styles.skeletonCard} />
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    if (error) {
        if (errorStatus === 404) {
            return (
                <div className={styles.blankState}>
                    <p className={styles.blankTitle}>Store does not exist</p>
                    <p className={styles.blankText}>Check the store link or contact the seller you are trying to shop from.</p>
                </div>
            );
        }

        if (errorStatus === 403 && errorCode === "STORE_NOT_OPEN") {
            return (
                <div className={styles.blankState}>
                    <p className={styles.blankTitle}>This store is not open yet</p>
                    <p className={styles.blankText}>The seller is still setting it up. Please check back soon.</p>
                </div>
            );
        }

        if (errorStatus === 403) {
            return (
                <div className={styles.blankState}>
                    <p className={styles.blankTitle}>Store temporarily unavailable</p>
                    <p className={styles.blankText}>This store is currently paused by the seller.</p>
                </div>
            );
        }

        return (
            <div className={styles.blankState}>
                <p className={styles.blankTitle}>{error}</p>
                <button className={styles.retryBtn} onClick={loadStore}>
                    Try again
                </button>
            </div>
        );
    }

    return (
        <div className={styles.container}>
            {store?.preview ? <PreviewBanner /> : null}
            <Navbar store={store} rating={storeRating} searchTerm={searchTerm} onSearchChange={handleSearchChange} />
            <HeroSection store={store} />

            <CategoryTabs
                categories={Array.isArray(categories) ? categories : []}
                activeTab={activeCategory}
                onSelectCategory={handleSelectCategory}
            />

            <main className={styles.content}>
                <ProductGrid products={visibleProducts} slug={slug} />
            </main>

            <Footer store={store} />
            <OrderTray slug={slug} />
            <StoreBottomNav sellerId={store?._id} slug={store?.slug} />
            <EmailCapturePopup show={showEmailPopup} onClose={() => setShowEmailPopup(false)} sellerId={store?._id} />
        </div>
    );
};

export default StorePage;