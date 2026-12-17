import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { trackProductClick, trackStoreVisit, getProduct, getStore, getProductReviews } from "../api/api";
import { getOrCreateSessionId } from "../utils/session";
import Navbar from "../buyerComponent/Navbar";
import PreviewBanner from "../pages/PreviewBanner";
import styles from "./ProductPage.module.css";

const TRAY_KEY = (slug) => `moonstore_order_${slug}`;

const naira = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

const ProductPage = () => {
    const { slug, productSlug } = useParams();
    const navigate = useNavigate();

    const [product, setProduct] = useState(null);
    const [store, setStore] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [selectedColor, setSelectedColor] = useState("");
    const [selectedSize, setSelectedSize] = useState("");
    const [quantity, setQuantity] = useState(1);
    const [currentImage, setCurrentImage] = useState(0);
    const [copied, setCopied] = useState(false);

    const [buyerName, setBuyerName] = useState("");
    const [deliveryAddress, setDeliveryAddress] = useState("");
    const [deliveryCity, setDeliveryCity] = useState("");
    const [deliveryPhone, setDeliveryPhone] = useState("");
    const [addressAlreadySaved, setAddressAlreadySaved] = useState(false);
    const [showChangeAddress, setShowChangeAddress] = useState(false);

    const [deliveryZones, setDeliveryZones] = useState([]);
    const [selectedZone, setSelectedZone] = useState(null);

    const [addedToTray, setAddedToTray] = useState(false);

    const [reviews, setReviews] = useState([]);
    const [averageRating, setAverageRating] = useState(0);
    const [totalReviews, setTotalReviews] = useState(0);
    const [reviewPage, setReviewPage] = useState(1);
    const [hasMoreReviews, setHasMoreReviews] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);

    const loadData = async () => {
        setError(null);
        setLoading(true);

        // a different product starts from a clean choice
        setCurrentImage(0);
        setQuantity(1);
        setSelectedColor("");
        setSelectedSize("");
        setAddedToTray(false);

        try {
            const [storeData, productData] = await Promise.all([getStore(slug), getProduct(slug, productSlug)]);
            if (storeData.error || productData.error) {
                setError(storeData.error || productData.error || "Product not found.");
                setLoading(false);
                return;
            }
            setStore(storeData.store);
            // the owner looking at their own preview is not a visit
            if (!storeData.store.preview) {
                trackStoreVisit({
                    sellerId: storeData.store._id,
                    sessionId: getOrCreateSessionId(),
                    referrer: document.referrer || "",
                });
            }
            setProduct(productData.product);
            setDeliveryZones(storeData.store.deliveryOptions || []);

            try {
                const existing = localStorage.getItem(TRAY_KEY(slug));
                if (existing) {
                    const tray = JSON.parse(existing);
                    if (tray.deliveryAddress) {
                        setDeliveryAddress(tray.deliveryAddress);
                        setDeliveryCity(tray.deliveryCity || "");
                        setDeliveryPhone(tray.deliveryPhone || "");
                        setBuyerName(tray.buyerName || "");
                        setAddressAlreadySaved(true);
                    }
                    if (tray.deliveryZone) {
                        setSelectedZone(tray.deliveryZone);
                    }
                }
            } catch {
                // ignore
            }

            setLoading(false);
        } catch {
            setError("Something went wrong. Please try again.");
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, [slug, productSlug]);

    const loadReviews = async (page) => {
        if (!product?._id) return;

        const data = await getProductReviews(product._id, page);
        if (data.error) return;

        setReviews((prev) => (page === 1 ? data.reviews : [...prev, ...data.reviews]));
        setAverageRating(data.averageRating);
        setTotalReviews(data.totalReviews);
        setHasMoreReviews(data.hasMore);
        setReviewPage(page);
    };

    useEffect(() => {
        loadReviews(1);
    }, [product]);

    const handleMoreReviews = async () => {
        setLoadingMore(true);
        await loadReviews(reviewPage + 1);
        setLoadingMore(false);
    };

    useEffect(() => {
        if (!product) return;
        document.title = `${product.name} - ${store?.businessName || "MoonStore"}`;

        const setMetaProperty = (property, content) => {
            let el = document.querySelector(`meta[property="${property}"]`);
            if (!el) {
                el = document.createElement("meta");
                el.setAttribute("property", property);
                document.head.appendChild(el);
            }
            el.setAttribute("content", content);
        };

        const setMetaName = (name, content) => {
            let el = document.querySelector(`meta[name="${name}"]`);
            if (!el) {
                el = document.createElement("meta");
                el.setAttribute("name", name);
                document.head.appendChild(el);
            }
            el.setAttribute("content", content);
        };

        const description = product.description || naira(product.price);
        const image = product.images && product.images.length > 0 ? product.images[0] : "";

        setMetaProperty("og:title", product.name);
        setMetaProperty("og:description", description);
        setMetaProperty("og:image", image);
        setMetaProperty("og:url", window.location.href);
        setMetaProperty("og:type", "product");
        setMetaName("twitter:card", "summary_large_image");
        setMetaName("twitter:title", product.name);
        setMetaName("twitter:description", description);
        setMetaName("twitter:image", image);
    }, [product, store]);

    // a buyer cannot ask for more than the seller has in stock
    const maxQuantity = typeof product?.stockCount === "number" && product.stockCount > 0 ? product.stockCount : 99;

    const handleIncrease = () => setQuantity((prev) => Math.min(prev + 1, maxQuantity));

    const handleDecrease = () => setQuantity((prev) => Math.max(prev - 1, 1));

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // the browser blocked copying, so nothing is shown as copied
        }
    };

    const getMissingChoice = () => {
        if (product.colors && product.colors.length > 0 && !selectedColor) return "Please choose a color.";
        if (product.sizes && product.sizes.length > 0 && !selectedSize) return "Please choose a size.";
        if (deliveryZones.length > 0 && !selectedZone) return "Please choose a delivery location.";
        if (!buyerName.trim() || !deliveryAddress.trim() || !deliveryCity.trim() || !deliveryPhone.trim()) {
            return "Please fill in your delivery details.";
        }
        return "";
    };

    const handleAddToOrder = () => {
        if (!product.inStock || getMissingChoice()) return;

        try {
            const existing = localStorage.getItem(TRAY_KEY(slug));
            const tray = existing
                ? JSON.parse(existing)
                : {
                      slug,
                      items: [],
                      buyerName: "",
                      deliveryAddress: "",
                      deliveryCity: "",
                      deliveryPhone: "",
                      deliveryZone: null,
                  };

            if (!tray.deliveryAddress && deliveryAddress) {
                tray.deliveryAddress = deliveryAddress;
                tray.deliveryCity = deliveryCity;
                tray.deliveryPhone = deliveryPhone;
                tray.buyerName = buyerName;
            }

            if (!tray.deliveryZone && selectedZone) {
                tray.deliveryZone = selectedZone;
            }

            tray.items.push({
                productSlug: product.slug,
                productName: product.name,
                price: product.price,
                quantity,
                colors: selectedColor ? [selectedColor] : null,
                sizes: selectedSize ? [selectedSize] : null,
                image: product.images && product.images.length > 0 ? product.images[0] : null,
            });

            localStorage.setItem(TRAY_KEY(slug), JSON.stringify(tray));

            trackProductClick({
                sellerId: store._id,
                productId: product._id,
                sessionId: getOrCreateSessionId(),
            });

            setAddedToTray(true);
            setTimeout(() => {
                navigate(`/${slug}`);
            }, 600);
        } catch {
            navigate(`/${slug}`);
        }
    };

    if (loading) {
        return (
            <div className={styles.page}>
                <div className={styles.skeletonNav} />
                <div className={styles.main}>
                    <div className={styles.layout}>
                        <div className={styles.skeletonImage} />
                        <div className={styles.skeletonInfo}>
                            <div className={styles.skeletonLine} />
                            <div className={styles.skeletonLineShort} />
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (error || !product) {
        return (
            <div className={styles.centered}>
                <p className={styles.errorText}>{error || "Product not found."}</p>
                <button className={styles.retryBtn} onClick={loadData}>
                    Try again
                </button>
                <button className={styles.backBtnAlt} onClick={() => navigate(`/${slug}`)}>
                    ← Back to store
                </button>
            </div>
        );
    }

    const missingChoice = getMissingChoice();
    const isPreview = !!store?.preview;
    const deliveryFee = selectedZone ? selectedZone.price : 0;
    const total = product.price * quantity + deliveryFee;
    const showLowStock =
        product.stockCount !== undefined && product.stockCount !== null && product.inStock && product.stockCount <= 5;

    return (
        <div className={styles.page}>
            {isPreview ? <PreviewBanner /> : null}
            <Navbar store={store} compact />

            <div className={styles.main}>
                <button className={styles.backLink} onClick={() => navigate(`/${slug}`)}>
                    ← Back to store
                </button>

                <div className={styles.layout}>
                    {product.images && product.images.length > 0 ? (
                        <div className={styles.imageCard}>
                            <img src={product.images[currentImage]} alt={product.name} className={styles.mainImage} />
                            {product.images.length > 1 ? (
                                <div className={styles.thumbnails}>
                                    {product.images.map((img, i) => (
                                        <img
                                            key={i}
                                            src={img}
                                            alt={`${product.name} view ${i + 1}`}
                                            className={
                                                i === currentImage ? `${styles.thumb} ${styles.activeThumb}` : styles.thumb
                                            }
                                            onClick={() => setCurrentImage(i)}
                                        />
                                    ))}
                                </div>
                            ) : null}
                        </div>
                    ) : (
                        <div className={styles.noImage}>No image available</div>
                    )}

                    <div className={styles.infoCard}>
                        <div className={styles.titleBlock}>
                            {!product.inStock ? <span className={styles.soldOutBadge}>Sold out</span> : null}
                            <h1 className={styles.name}>{product.name}</h1>
                            <p className={styles.price}>{naira(product.price)}</p>
                            {showLowStock ? <p className={styles.lowStockText}>Only {product.stockCount} left</p> : null}
                        </div>

                        {product.description ? <p className={styles.description}>{product.description}</p> : null}

                        {product.colors && product.colors.length > 0 ? (
                            <div className={styles.section}>
                                <p className={styles.label}>Color</p>
                                <div className={styles.options}>
                                    {product.colors.map((color) => (
                                        <button
                                            key={color}
                                            className={
                                                selectedColor === color
                                                    ? `${styles.optionBtn} ${styles.activeOption}`
                                                    : styles.optionBtn
                                            }
                                            onClick={() => setSelectedColor(color)}
                                        >
                                            {color}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : null}

                        {product.sizes && product.sizes.length > 0 ? (
                            <div className={styles.section}>
                                <p className={styles.label}>Size</p>
                                <div className={styles.options}>
                                    {product.sizes.map((size) => (
                                        <button
                                            key={size}
                                            className={
                                                selectedSize === size
                                                    ? `${styles.optionBtn} ${styles.activeOption}`
                                                    : styles.optionBtn
                                            }
                                            onClick={() => setSelectedSize(size)}
                                        >
                                            {size}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : null}

                        <div className={styles.section}>
                            <p className={styles.label}>Delivery details</p>

                            {deliveryZones.length > 0 ? (
                                <div className={styles.zonePicker}>
                                    {deliveryZones.map((zone, i) => (
                                        <button
                                            key={i}
                                            type="button"
                                            className={
                                                selectedZone && selectedZone.label === zone.label
                                                    ? `${styles.zoneBtn} ${styles.activeZone}`
                                                    : styles.zoneBtn
                                            }
                                            onClick={() => setSelectedZone(zone)}
                                        >
                                            {zone.label} · {naira(zone.price)} ({zone.estimatedDays} days)
                                        </button>
                                    ))}
                                </div>
                            ) : null}

                            {addressAlreadySaved && !showChangeAddress ? (
                                <div className={styles.savedAddress}>
                                    <p className={styles.savedLine}>
                                        {buyerName}
                                        {deliveryPhone ? ` · ${deliveryPhone}` : ""}
                                    </p>
                                    <p className={styles.savedLine}>
                                        {deliveryAddress}
                                        {deliveryCity ? `, ${deliveryCity}` : ""}
                                    </p>
                                    <button className={styles.changeAddressBtn} onClick={() => setShowChangeAddress(true)}>
                                        Change address
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <input
                                        className={styles.input}
                                        type="text"
                                        placeholder="Your name"
                                        autoComplete="name"
                                        maxLength={60}
                                        value={buyerName}
                                        onChange={(e) => setBuyerName(e.target.value)}
                                    />
                                    <input
                                        className={styles.input}
                                        type="text"
                                        placeholder="Delivery address"
                                        autoComplete="street-address"
                                        maxLength={200}
                                        value={deliveryAddress}
                                        onChange={(e) => setDeliveryAddress(e.target.value)}
                                    />
                                    <input
                                        className={styles.input}
                                        type="text"
                                        placeholder="City"
                                        autoComplete="address-level2"
                                        maxLength={60}
                                        value={deliveryCity}
                                        onChange={(e) => setDeliveryCity(e.target.value)}
                                    />
                                    <input
                                        className={styles.input}
                                        type="tel"
                                        placeholder="Phone number for delivery"
                                        autoComplete="tel"
                                        maxLength={15}
                                        value={deliveryPhone}
                                        onChange={(e) => setDeliveryPhone(e.target.value)}
                                    />
                                </>
                            )}
                        </div>

                        <div className={styles.section}>
                            <p className={styles.label}>Quantity</p>
                            <div className={styles.quantityControl}>
                                <button className={styles.qtyBtn} onClick={handleDecrease} disabled={quantity <= 1} aria-label="Less">
                                    −
                                </button>
                                <span className={styles.qtyValue}>{quantity}</span>
                                <button
                                    className={styles.qtyBtn}
                                    onClick={handleIncrease}
                                    disabled={quantity >= maxQuantity}
                                    aria-label="More"
                                >
                                    +
                                </button>
                            </div>
                        </div>

                        <div className={styles.actionBar}>
                            {isPreview ? (
                                <p className={styles.missingHint}>Preview only. Buyers can order once your store opens.</p>
                            ) : missingChoice ? (
                                <p className={styles.missingHint}>{missingChoice}</p>
                            ) : null}

                            <div className={styles.actionRow}>
                                <div className={styles.totalBlock}>
                                    <span className={styles.totalLabel}>Total</span>
                                    <span className={styles.totalValue}>{naira(total)}</span>
                                    {selectedZone ? (
                                        <span className={styles.deliveryLine}>incl. {naira(deliveryFee)} delivery</span>
                                    ) : null}
                                </div>

                                <button
                                    className={addedToTray ? `${styles.orderBtn} ${styles.addedBtn}` : styles.orderBtn}
                                    onClick={handleAddToOrder}
                                    disabled={!product.inStock || addedToTray || isPreview || missingChoice !== ""}
                                >
                                    {addedToTray ? "✓ Added" : "Add to Cart"}
                                </button>
                            </div>
                        </div>

                        <button className={styles.copyBtn} onClick={handleCopyLink}>
                            {copied ? "✓ Link copied" : "Copy product link"}
                        </button>
                    </div>
                </div>

                <div className={styles.reviewsCard}>
                    <p className={styles.reviewsTitle}>
                        {totalReviews > 0
                            ? `★ ${averageRating.toFixed(1)} · ${totalReviews} review${totalReviews === 1 ? "" : "s"}`
                            : "No reviews yet"}
                    </p>
                    <p className={styles.reviewsNote}>Only buyers whose order was delivered and completed can leave a review.</p>

                    <div className={styles.reviewsList}>
                        {reviews.map((review) => {
                            const stars = Math.min(5, Math.max(0, Number(review.rating) || 0));

                            return (
                                <div key={review._id} className={styles.reviewItem}>
                                    <p className={styles.reviewStars}>
                                        {"★".repeat(stars)}
                                        {"☆".repeat(5 - stars)}
                                    </p>
                                    {review.comment ? <p className={styles.reviewText}>{review.comment}</p> : null}
                                    <p className={styles.reviewMeta}>
                                        {`${review.buyerFirstName || "Buyer"} · Verified purchase · ${new Date(review.createdAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}`}
                                    </p>
                                    {review.replyText ? (
                                        <div className={styles.reviewReply}>
                                            <p className={styles.reviewReplyLabel}>Reply from the seller</p>
                                            <p className={styles.reviewText}>{review.replyText}</p>
                                        </div>
                                    ) : null}
                                </div>
                            );
                        })}
                    </div>

                    {hasMoreReviews ? (
                        <button className={styles.reviewMoreBtn} onClick={handleMoreReviews} disabled={loadingMore}>
                            {loadingMore ? "Loading..." : "Show more reviews"}
                        </button>
                    ) : null}
                </div>
            </div>
        </div>
    );
};

export default ProductPage;