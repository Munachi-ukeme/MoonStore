import { useState, useEffect, useCallback } from "react";
import { getReviewsAdmin, removeReviewAdmin } from "../api/api";
import styles from "./AdminReviewsPage.module.css";

const renderStars = (value) => `${"★".repeat(value)}${"☆".repeat(5 - value)}`;

const formatDate = (value) =>
    new Date(value).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });

const AdminReviewsPage = () => {
    const [reviews, setReviews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [target, setTarget] = useState(null);
    const [reason, setReason] = useState("");
    const [removing, setRemoving] = useState(false);
    const [popup, setPopup] = useState(null);

    const loadReviews = useCallback(async () => {
        setLoading(true);
        const data = await getReviewsAdmin();

        if (data.error) {
            setError(data.error);
        } else {
            setError("");
            setReviews(data.reviews);
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        loadReviews();
    }, [loadReviews]);

    const handleRemove = async () => {
        setRemoving(true);
        const data = await removeReviewAdmin(target._id, reason.trim());
        setRemoving(false);

        if (data.error) {
            setPopup({ title: "Not removed", text: data.error });
            return;
        }

        setReviews((prev) => prev.filter((review) => review._id !== target._id));
        setTarget(null);
        setReason("");
    };

    if (loading) return <p className={styles.note}>Loading reviews...</p>;

    if (error) {
        return (
            <div className={styles.page}>
                <p className={styles.note}>{error}</p>
                <button className={styles.btn} onClick={loadReviews}>Try again</button>
            </div>
        );
    }

    return (
        <div className={styles.page}>
            <h2 className={styles.heading}>Reviews</h2>
            <p className={styles.note}>The latest 100 reviews. Remove only abusive, false or off-topic ones. A removed review cannot be posted again for that order.</p>

            {reviews.length === 0 ? <p className={styles.note}>No reviews yet.</p> : null}

            <div className={styles.list}>
                {reviews.map((review) => (
                    <div key={review._id} className={styles.card}>
                        <div className={styles.top}>
                            <span className={styles.store}>{review.sellerId?.businessName || "Store"}</span>
                            <span className={styles.date}>{formatDate(review.createdAt)}</span>
                        </div>

                        <p className={styles.stars}>Store {renderStars(review.storeRating)}</p>

                        {review.items.map((item) => (
                            <p key={item.productId} className={styles.item}>
                                {item.productName} <span className={styles.stars}>{renderStars(item.rating)}</span>
                            </p>
                        ))}

                        {review.comment ? <p className={styles.comment}>{review.comment}</p> : null}

                        {review.replyText ? (
                            <p className={styles.reply}>Seller reply: {review.replyText}</p>
                        ) : null}

                        <p className={styles.meta}>By {review.buyerFirstName || "Buyer"}</p>

                        <button
                            className={styles.removeBtn}
                            onClick={() => {
                                setTarget(review);
                                setReason("");
                            }}
                        >
                            Remove
                        </button>
                    </div>
                ))}
            </div>

            {target ? (
                <div className={styles.overlay}>
                    <div className={styles.modal}>
                        <h3>Remove this review?</h3>
                        <p>It will disappear from the store and product pages. Add a short reason for your records.</p>
                        <textarea
                            className={styles.textarea}
                            value={reason}
                            maxLength={300}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="Reason (optional)"
                            rows={3}
                        />
                        <div className={styles.modalBtns}>
                            <button className={styles.cancelBtn} onClick={() => setTarget(null)} disabled={removing}>
                                Keep it
                            </button>
                            <button className={styles.dangerBtn} onClick={handleRemove} disabled={removing}>
                                {removing ? "Removing..." : "Remove"}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

            {popup ? (
                <div className={styles.overlay}>
                    <div className={styles.modal}>
                        <h3>{popup.title}</h3>
                        <p>{popup.text}</p>
                        <button className={styles.btn} onClick={() => setPopup(null)}>OK</button>
                    </div>
                </div>
            ) : null}
        </div>
    );
};

export default AdminReviewsPage;