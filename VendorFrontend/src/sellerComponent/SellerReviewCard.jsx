import { useState, useEffect, useCallback } from "react";
import { getSellerOrderReview, replyToOrderReview } from "../api/api";
import styles from "./SellerReviewCard.module.css";

const REPLY_MAX = 300;

const renderStars = (value) => `${"★".repeat(value)}${"☆".repeat(5 - value)}`;

const SellerReviewCard = ({ conversationId }) => {
    const [review, setReview] = useState(null);
    const [loaded, setLoaded] = useState(false);
    const [reply, setReply] = useState("");
    const [sending, setSending] = useState(false);
    const [popup, setPopup] = useState(null);

    const loadReview = useCallback(async () => {
        const data = await getSellerOrderReview(conversationId);
        setReview(data.error ? null : data.review);
        setLoaded(true);
    }, [conversationId]);

    useEffect(() => {
        loadReview();
    }, [loadReview]);

    const handleReply = async () => {
        if (!reply.trim()) {
            setPopup({ title: "One more step", text: "Please write your reply first." });
            return;
        }

        setSending(true);
        const data = await replyToOrderReview(conversationId, reply.trim());
        setSending(false);

        if (data.error) {
            setPopup({ title: "Reply not sent", text: data.error });
            return;
        }

        setReview(data.review);
        setReply("");
    };

    if (!loaded) return null;

    if (!review) {
        return (
            <div className={styles.card}>
                <p className={styles.title}>Buyer review</p>
                <p className={styles.text}>The buyer has not left a review yet. It will show here when they do.</p>
            </div>
        );
    }

    return (
        <>
            <div className={styles.card}>
                <p className={styles.title}>Buyer review</p>

                <div className={styles.row}>
                    <span className={styles.label}>Your store</span>
                    <span className={styles.stars}>{renderStars(review.storeRating)}</span>
                </div>

                {review.items.map((item) => (
                    <div key={item.productId} className={styles.row}>
                        <span className={styles.itemName}>{item.productName}</span>
                        <span className={styles.stars}>{renderStars(item.rating)}</span>
                    </div>
                ))}

                {review.comment ? <p className={styles.comment}>{review.comment}</p> : null}

                {review.replyText ? (
                    <div className={styles.reply}>
                        <p className={styles.label}>Your reply (public)</p>
                        <p className={styles.comment}>{review.replyText}</p>
                    </div>
                ) : (
                    <div className={styles.replyBox}>
                        <p className={styles.label}>Reply publicly. You can reply only once.</p>
                        <textarea
                            className={styles.textarea}
                            value={reply}
                            maxLength={REPLY_MAX}
                            onChange={(e) => setReply(e.target.value)}
                            placeholder="Thank the buyer or answer their comment. No links or phone numbers."
                            rows={3}
                        />
                        <p className={styles.counter}>{reply.length}/{REPLY_MAX}</p>
                        <button className={styles.replyBtn} onClick={handleReply} disabled={sending}>
                            {sending ? "Sending..." : "Send reply"}
                        </button>
                    </div>
                )}
            </div>

            {popup ? (
                <div className={styles.overlay}>
                    <div className={styles.modal}>
                        <h3>{popup.title}</h3>
                        <p>{popup.text}</p>
                        <button className={styles.okBtn} onClick={() => setPopup(null)}>OK</button>
                    </div>
                </div>
            ) : null}
        </>
    );
};

export default SellerReviewCard;