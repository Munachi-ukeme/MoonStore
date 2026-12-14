import { useState, useEffect, useCallback } from "react";
import { getOrderReviewStatus, submitOrderReview } from "../api/api";
import styles from "./OrderReviewCard.module.css";

const COMMENT_MAX = 300;

const renderStars = (value) => `${"★".repeat(value)}${"☆".repeat(5 - value)}`;

const StarPicker = ({ value, onChange, label }) => (
    <div className={styles.starRow} role="group" aria-label={label}>
        {[1, 2, 3, 4, 5].map((star) => (
            <button
                key={star}
                type="button"
                className={star <= value ? styles.starOn : styles.starOff}
                onClick={() => onChange(star)}
                aria-label={`${star} star${star === 1 ? "" : "s"}`}
            >
                ★
            </button>
        ))}
    </div>
);

const OrderReviewCard = ({ conversationId, sessionId }) => {
    const [status, setStatus] = useState("loading");
    const [items, setItems] = useState([]);
    const [review, setReview] = useState(null);

    const [storeRating, setStoreRating] = useState(0);
    const [itemRatings, setItemRatings] = useState({});
    const [comment, setComment] = useState("");
    const [sending, setSending] = useState(false);
    const [popup, setPopup] = useState(null);

    const loadStatus = useCallback(async () => {
        const data = await getOrderReviewStatus(conversationId, sessionId);

        if (data.error) {
            setStatus("error");
            return;
        }

        setStatus(data.status);
        setItems(data.items || []);
        setReview(data.review || null);
    }, [conversationId, sessionId]);

    useEffect(() => {
        loadStatus();
    }, [loadStatus]);

    const handleSubmit = async () => {
        if (storeRating < 1) {
            setPopup({ title: "One more step", text: "Please rate the store from 1 to 5 stars." });
            return;
        }

        const missing = items.some((item) => !itemRatings[item.productId]);
        if (missing) {
            setPopup({ title: "One more step", text: "Please rate every product from 1 to 5 stars." });
            return;
        }

        setSending(true);
        const data = await submitOrderReview(conversationId, sessionId, {
            storeRating,
            itemRatings: items.map((item) => ({ productId: item.productId, rating: itemRatings[item.productId] })),
            comment: comment.trim(),
        });
        setSending(false);

        if (data.error) {
            setPopup({ title: "Review not sent", text: data.error });
            return;
        }

        setPopup({ title: "Thank you", text: "Your review helps other buyers and the seller." });
        await loadStatus();
    };

    const renderBody = () => {
        if (status === "loading" || status === "error" || status === "not_ready") return null;

        if (status === "reviewed") {
            if (!review) return null;

            return (
                <div className={styles.card}>
                    <p className={styles.title}>Your review</p>
                    <p className={styles.label}>Store</p>
                    <p className={styles.stars}>{renderStars(review.storeRating)}</p>

                    {review.items.map((item) => (
                        <div key={item.productId} className={styles.doneItem}>
                            <p className={styles.itemName}>{item.productName}</p>
                            <p className={styles.stars}>{renderStars(item.rating)}</p>
                        </div>
                    ))}

                    {review.comment ? <p className={styles.comment}>{review.comment}</p> : null}

                    {review.replyText ? (
                        <div className={styles.reply}>
                            <p className={styles.label}>Reply from the seller</p>
                            <p className={styles.comment}>{review.replyText}</p>
                        </div>
                    ) : null}
                </div>
            );
        }

        return (
            <div className={styles.card}>
                <p className={styles.title}>How was your order?</p>
                <p className={styles.text}>Your review is shown on the store and product pages. It takes one minute.</p>

                <p className={styles.label}>Rate the store</p>
                <StarPicker value={storeRating} onChange={setStoreRating} label="Store rating" />

                {items.map((item) => (
                    <div key={item.productId} className={styles.itemBlock}>
                        {item.image ? (
                            <img src={item.image} alt={item.name} className={styles.itemImg} />
                        ) : (
                            <span className={styles.itemImgEmpty}>🛍️</span>
                        )}
                        <div className={styles.itemInfo}>
                            <p className={styles.itemName}>{item.name}</p>
                            <StarPicker
                                value={itemRatings[item.productId] || 0}
                                onChange={(star) => setItemRatings((prev) => ({ ...prev, [item.productId]: star }))}
                                label={`Rating for ${item.name}`}
                            />
                        </div>
                    </div>
                ))}

                <textarea
                    className={styles.textarea}
                    value={comment}
                    maxLength={COMMENT_MAX}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Add a short comment (optional). No links or phone numbers."
                    rows={3}
                />
                <p className={styles.counter}>{comment.length}/{COMMENT_MAX}</p>

                <button className={styles.submitBtn} onClick={handleSubmit} disabled={sending}>
                    {sending ? "Sending..." : "Submit review"}
                </button>
            </div>
        );
    };

    return (
        <>
            {renderBody()}

            {popup ? (
                <div className={styles.overlay}>
                    <div className={styles.modal}>
                        <h3>{popup.title}</h3>
                        <p>{popup.text}</p>
                        <button className={styles.okBtn} onClick={() => setPopup(null)}>
                            OK
                        </button>
                    </div>
                </div>
            ) : null}
        </>
    );
};

export default OrderReviewCard;