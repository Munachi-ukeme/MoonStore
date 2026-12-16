import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { getSellerConversations } from "../api/api";
import { getOrCreateSessionId, getSavedEmail } from "../utils/session";
import styles from "./BuyerOrdersPage.module.css";

const BuyerOrdersPage = () => {
    const { slug } = useParams();
    const navigate = useNavigate();
    const [conversations, setConversations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const loadConversations = async () => {
            const sessionId = getOrCreateSessionId();
            const result = await getSellerConversations(slug, sessionId);
            if (result.error) {
                setError(result.error);
            } else {
                setConversations(result.conversations || []);
            }
            setLoading(false);
        };
        loadConversations();
    }, [slug]);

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

        if (conversations?.length === 0) {
            return (
                <div className={styles.emptyState}>
                    <p className={styles.emptyIcon}>🛍️</p>
                    <p className={styles.emptyTitle}>No orders yet</p>
                    <p className={styles.emptyText}>
                    Browse this store and tap Order Now on any product to place an order.
                    </p>
                    <button
                        className={styles.browseBtn}
                        onClick={() => navigate(`/${slug}`)}
                    >
                        Browse Store
                    </button>
                </div>
            );
        }

        return (
            <div className={styles.list}>
                {conversations?.map((conv) => (
                    <button
                        key={conv._id}
                        className={styles.row}
                        onClick={() => navigate(`/${slug}/chat/${conv._id}`)}
                    >
                        <div className={styles.avatar}>
                            {conv.sellerId?.logo ? (
                                <img
                                    src={conv.sellerId.logo}
                                    alt={conv.sellerId?.businessName || "Store"} // FIX: Added safety chaining fallback
                                    className={styles.avatarImg}
                                />
                            ) : (
                                <span className={styles.avatarIcon}>🛍️</span>
                            )}
                        </div>

                        <div className={styles.rowInfo}>
                            <div className={styles.rowTop}>
                                <p className={styles.productName}>
                                    {conv.productId?.name || "Order"}
                                </p>
                                <p className={styles.time}>
                                    {formatTime(conv.updatedAt)}
                                </p>
                            </div>
                            <div className={styles.rowBottom}>
                                <p className={styles.lastMessage}>
                                {`Order #${String(conv._id).slice(-6).toUpperCase()}`}
                                </p>
                                {renderBadge(conv.orderStage)}
                            </div>
                        </div>
                    </button>
                ))}
            </div>
        );
    };

    return (
        <div className={styles.page}>
            <div className={styles.header}>
                <button
                    className={styles.backBtn}
                    onClick={() => navigate(`/${slug}`)}
                >
                    ←
                </button>
                <p className={styles.title}>My Orders</p>
                <button
                    className={styles.dashboardBtn}
                    onClick={() => {
                        const email = getSavedEmail();
                        if (email) {
                            navigate("/my-orders");
                        } else {
                            navigate("/");
                        }
                    }}
                >
                    All Orders
                </button>
            </div>

            {renderContent()}
        </div>
    );
};

const formatTime = (dateString) => {
  if (!dateString) return "";
  
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  
  if (diffMs < 0) return "Just now"; // Safety fallback for clock variations

  // Calculate clean integers up front
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  // Time formatting hierarchy
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "Yesterday";
  
  // Show day name if it is within the last week
  if (diffDays < 7) {
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    return days[date.getDay()];
  }
  
  // Return localized date for older messages (e.g., "17 Jul")
  return date.toLocaleDateString("en-NG", { day: "numeric", month: "short" });
};

export default BuyerOrdersPage;
