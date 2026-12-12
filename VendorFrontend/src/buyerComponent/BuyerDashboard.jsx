import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getBuyerConversations } from "../api/api";
import { getSavedEmail } from "../utils/session";
import styles from "./BuyerDashboard.module.css";

const BuyerDashboard = () => {
    const navigate = useNavigate();
    const [conversations, setConversations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const email = getSavedEmail();

        // if buyer has no saved email, redirect to homepage
        if (!email) {
            navigate("/");
            return;
        }

        const loadConversations = async () => {
            const stored = localStorage.getItem("moonstore_session_ids");
            const storedIds = stored ? JSON.parse(stored) : [];
            const currentId = localStorage.getItem("moonstore_session_id");
            const sessionIds = Array.from(new Set([...storedIds, currentId].filter(Boolean)));

            if (sessionIds.length === 0) {
                setLoading(false);
                return;
            }

            const result = await getBuyerConversations(sessionIds);

            if (result.error) {
                setError(result.error);
            } else {
                setConversations(result.conversations || []);
            }

            setLoading(false);
        };

        loadConversations();
    }, [navigate]);

      const renderBadge = (stage) => {
        if (stage === "awaiting_payment") {
            return <span className={`${styles.badge} ${styles.activeBadge}`}>Unpaid</span>;
        }
        if (stage === "expired") {
            return <span className={`${styles.badge} ${styles.greyBadge}`}>Expired</span>;
        }
        if (stage === "payment_held") {
            return <span className={`${styles.badge} ${styles.paidBadge}`}>Paid</span>;
        }
        if (stage === "shipped") {
            return <span className={`${styles.badge} ${styles.newBadge}`}>Shipped</span>;
        }
        if (stage === "delivered") {
            return <span className={`${styles.badge} ${styles.newBadge}`}>Delivered</span>;
        }
        if (stage === "released") {
            return <span className={`${styles.badge} ${styles.paidBadge}`}>Completed</span>;
        }
        if (stage === "disputed") {
            return <span className={`${styles.badge} ${styles.redBadge}`}>Dispute</span>;
        }
        if (stage === "refunded") {
            return <span className={`${styles.badge} ${styles.greyBadge}`}>Refunded</span>;
        }
        return <span className={`${styles.badge} ${styles.newBadge}`}>New</span>;
    };  

    const renderContent = () => {
        if (loading) {
            return <p className={styles.stateText}>Loading your orders...</p>;
        }

        if (error) {
            return <p className={styles.errorText}>{error}</p>;
        }

        if (conversations.length === 0) {
            return (
                <div className={styles.emptyState}>
                    <p className={styles.emptyIcon}>🛍️</p>
                    <p className={styles.emptyTitle}>No orders yet</p>
                    <p className={styles.emptyText}>
                        Visit any MoonStore seller and click Order Now to start shopping.
                    </p>
                </div>
            );
        }

        return (
            <div className={styles.list}>
                {conversations?.map((conv) => (
                    <div key={conv._id} className={styles.row}>
                        <div className={styles.rowInfo}>
                            <p className={styles.sellerName}>{conv.sellerId?.businessName}</p>
                            <p className={styles.productName}>{conv.productIds?.[0]?.name}</p>
                        </div>
                        <div className={styles.rowRight}>
                            {renderBadge(conv.orderStage)}
                            <button
                                className={styles.viewBtn}
                                onClick={() =>
                                    navigate(`/${conv.sellerId?.slug}/chat/${conv._id}`, {
                                        state: { sessionId: conv.buyerSessionId }
                                    })
                                }
                            >
                                View Chat
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        );
    };

    return (
        <div className={styles.page}>
            <div className={styles.header}>
                <button className={styles.backBtn} onClick={() => navigate(-1)}>
                    ←
                </button>
                <h1 className={styles.title}>My Orders</h1>
            </div>

            {renderContent()}
        </div>
    );
};

export default BuyerDashboard;