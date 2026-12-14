import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { trackProductClick, trackStoreVisit, getProduct, getStore, getProductReviews } from "../api/api";
import { getOrCreateSessionId } from "../utils/session";
import styles from "./ProductPage.module.css";
import Navbar from "../buyerComponent/Navbar";

const TRAY_KEY = (slug) => `moonstore_order_${slug}`;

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
        try {
            const [storeData, productData] = await Promise.all([
                getStore(slug),
                getProduct(slug, productSlug),
            ]);
            if (storeData.error || productData.error) {
                setError(storeData.error || productData.error || "Product not found.");
                setLoading(false);
                return;
            }
            setStore(storeData.store);
            trackStoreVisit({
                sellerId: storeData.store._id,
                sessionId: getOrCreateSessionId(),
                referrer: document.referrer || "",
            });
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
        } catch (err) {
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

        const description = product.description || `₦${product.price.toLocaleString()}`;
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

    const handleIncrease = () => setQuantity((prev) => prev + 1);

    const handleDecrease = () => {
        if (quantity > 1) setQuantity((prev) => prev - 1);
    };

  const handleColorSelect = (color) => setSelectedColor(color);
const handleSizeSelect = (size) => setSelectedSize(size);

    const handleCopyLink = () => {
        navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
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
            const tray = existing ? JSON.parse(existing) : {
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
            <div className={styles.centered}>
                <p className={styles.loadingText}>Loading product...</p>
            </div>
        );
    }

    if (error || !product) {
        return (
            <div className={styles.centered}>
                <p className={styles.errorText}>{error || "Product not found."}</p>
                <button className={styles.retryBtn} onClick={loadData}>
                    Try Again
                </button>
                <button className={styles.backBtnAlt} onClick={() => navigate(`/${slug}`)}>
                    ← Back to Store
                </button>
            </div>
        );
    }

    const deliveryFee = selectedZone ? selectedZone.price : 0;
    const total = (product.price * quantity) + deliveryFee;

    return (
        <div className={styles.page}>
            <Navbar store={store} />

            <button className={styles.backBtn} onClick={() => navigate(`/${slug}`)}>
                ← Back to Store
            </button>

            <div className={styles.container}>

                {product.images && product.images.length > 0 ? (
                    <div className={styles.imageSection}>
                        <img
                            src={product.images[currentImage]}
                            alt={product.name}
                            className={styles.mainImage}
                        />
                        {product.images.length > 1 ? (
                            <div className={styles.thumbnails}>
                                {product.images.map((img, i) => (
                                    <img
                                        key={i}
                                        src={img}
                                        alt={`${product.name} view ${i + 1}`}
                                        className={
                                            i === currentImage
                                                ? `${styles.thumb} ${styles.activeThumb}`
                                                : styles.thumb
                                        }
                                        onClick={() => setCurrentImage(i)}
                                    />
                                ))}
                            </div>
                        ) : null}
                    </div>
                ) : (
                    <div className={styles.noImage}>
                        <p>No image available</p>
                    </div>
                )}

                <div className={styles.info}>
                    {product.inStock ? (
    <span className={styles.inStockBadge}>In Stock</span>
) : (
    <span className={styles.soldOutBadge}>Sold Out</span>
)}

{product.stockCount !== undefined && product.stockCount !== null && product.inStock && product.stockCount <= 5 ? (
    <p className={styles.lowStockText}>Only {product.stockCount} left</p>
) : null}

                    <h1 className={styles.name}>{product.name}</h1>
                    <p className={styles.price}>₦{product.price.toLocaleString()}</p>

                    {product.description ? (
                        <p className={styles.description}>{product.description}</p>
                    ) : null}

                    {product.colors && product.colors.length > 0 ? (
                        <div className={styles.selectorSection}>
                            <p className={styles.selectorLabel}>Color</p>
                            <p className={styles.deliveryHint}>Pick one color</p>
                            <div className={styles.options}>
                                {product.colors.map((color) => (
                                    <button
                                        key={color}
                                        className={
                                            selectedColor === color
                                                ? `${styles.optionBtn} ${styles.activeOption}`
                                                : styles.optionBtn
                                        }
                                        onClick={() => handleColorSelect(color)}
                                    >
                                        {color}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : null}

                    {product.sizes && product.sizes.length > 0 ? (
                        <div className={styles.selectorSection}>
                            <p className={styles.selectorLabel}>Size</p>
                            <p className={styles.deliveryHint}>Pick one size</p>
                            <div className={styles.options}>
                                {product.sizes.map((size) => (
                                    <button
                                        key={size}
                                        className={
                                            selectedSize === size
                                                ? `${styles.optionBtn} ${styles.activeOption}`
                                                : styles.optionBtn
                                        }
                                        onClick={() => handleSizeSelect(size)}
                                    >
                                        {size}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : null}

                    <div className={styles.deliverySection}>
                        <p className={styles.selectorLabel}>Delivery Details</p>
                        <p className={styles.deliveryHint}>Required — choose where we should deliver</p>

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
                                        {zone.label} — ₦{zone.price.toLocaleString()} ({zone.estimatedDays} days)
                                    </button>
                                ))}
                            </div>
                        ) : null}

                        {addressAlreadySaved && !showChangeAddress ? (
                            <div className={styles.savedAddress}>
                                <p className={styles.savedAddressText}>
                                    📦 {deliveryAddress}{deliveryCity ? `, ${deliveryCity}` : ""}
                                </p>
                                {deliveryPhone ? (
                                    <p className={styles.savedAddressText}>📞 {deliveryPhone}</p>
                                ) : null}
                                {buyerName ? (
                                    <p className={styles.savedAddressText}>👤 {buyerName}</p>
                                ) : null}
                                <button
                                    className={styles.changeAddressBtn}
                                    onClick={() => setShowChangeAddress(true)}
                                >
                                    Change address
                                </button>
                            </div>
                        ) : (
                            <>
                                <input
                                    className={styles.deliveryInput}
                                    type="text"
                                    placeholder="Your name"
                                    value={buyerName}
                                    onChange={(e) => setBuyerName(e.target.value)}
                                />
                                <input
                                    className={styles.deliveryInput}
                                    type="text"
                                    placeholder="Delivery address"
                                    value={deliveryAddress}
                                    onChange={(e) => setDeliveryAddress(e.target.value)}
                                />
                                <input
                                    className={styles.deliveryInput}
                                    type="text"
                                    placeholder="City"
                                    value={deliveryCity}
                                    onChange={(e) => setDeliveryCity(e.target.value)}
                                />
                                <input
                                    className={styles.deliveryInput}
                                    type="tel"
                                    placeholder="Phone number for delivery"
                                    value={deliveryPhone}
                                    onChange={(e) => setDeliveryPhone(e.target.value)}
                                />
                            </>
                        )}
                    </div>

                    <div className={styles.selectorSection}>
                        <p className={styles.selectorLabel}>Quantity</p>
                        <div className={styles.quantityControl}>
                            <button className={styles.qtyBtn} onClick={handleDecrease}>−</button>
                            <span className={styles.qtyValue}>{quantity}</span>
                            <button className={styles.qtyBtn} onClick={handleIncrease}>+</button>
                        </div>
                    </div>

                    <p className={styles.total}>
                        Total: ₦{total.toLocaleString()}
                        {selectedZone ? <span className={styles.deliveryLine}> (incl. ₦{deliveryFee.toLocaleString()} delivery)</span> : null}
                    </p>

                    {getMissingChoice() ? <p className={styles.missingHint}>{getMissingChoice()}</p> : null}
<button
    className={addedToTray ? `${styles.orderBtn} ${styles.addedBtn}` : styles.orderBtn}
    onClick={handleAddToOrder}
    disabled={!product.inStock || addedToTray || getMissingChoice() !== ""}
>
    {addedToTray ? "✓ Added!" : "Add to Cart"}
</button>

                    <button className={styles.copyBtn} onClick={handleCopyLink}>
                        {copied ? "✓ Link Copied!" : "Copy Product Link"}
                    </button>
                </div>
            </div>

            <div className={styles.reviewsSection}>
                <div className={styles.reviewsHeader}>
                    <p className={styles.reviewsTitle}>
                        {totalReviews > 0
                            ? `★ ${averageRating.toFixed(1)} · ${totalReviews} review${totalReviews === 1 ? "" : "s"}`
                            : "No reviews yet"}
                    </p>
                    <p className={styles.reviewsNote}>Only buyers whose order was delivered and completed can leave a review.</p>
                </div>

                <div className={styles.reviewsList}>
                    {reviews.map((review) => (
                        <div key={review._id} className={styles.reviewItem}>
                            <p className={styles.reviewItemStars}>
                                {"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}
                            </p>
                            {review.comment ? <p className={styles.reviewItemText}>{review.comment}</p> : null}
                            <p className={styles.reviewItemMeta}>
                                {`${review.buyerFirstName || "Buyer"} · Verified purchase · ${new Date(review.createdAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}`}
                            </p>
                            {review.replyText ? (
                                <div className={styles.reviewReply}>
                                    <p className={styles.reviewReplyLabel}>Reply from the seller</p>
                                    <p className={styles.reviewItemText}>{review.replyText}</p>
                                </div>
                            ) : null}
                        </div>
                    ))}
                </div>

                {hasMoreReviews ? (
                    <button className={styles.reviewMoreBtn} onClick={handleMoreReviews} disabled={loadingMore}>
                        {loadingMore ? "Loading..." : "Show more reviews"}
                    </button>
                ) : null}
            </div>
        </div>
    );
};

export default ProductPage;