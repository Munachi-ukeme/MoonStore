import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { getSellerInbox } from "../api/api";
import styles from "./SellerInboxPage.module.css";

const TABS = [
    { key: "toShip", label: "To ship" },
    { key: "shipped", label: "Shipped" },
    { key: "completed", label: "Completed" },
    { key: "disputed", label: "Disputed" },
];

const EMPTY_TEXT = {
    toShip: "No orders waiting to be shipped.",
    shipped: "No shipped orders right now.",
    completed: "No completed orders yet.",
    disputed: "No disputes. Good job.",
};

const getTabForStage = (stage) => {
    if (stage === "payment_held") return "toShip";
    if (stage === "shipped" || stage === "delivered") return "shipped";
    if (stage === "released" || stage === "refunded") return "completed";
    if (stage === "disputed") return "disputed";
    return null;
};

const formatMoney = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

const formatTime = (dateStr) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    const diffMins = Math.floor((Date.now() - date.getTime()) / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return "just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return "yesterday";
    return date.toLocaleDateString("en-NG", { day: "numeric", month: "short" });
};

const formatDeadline = (dateStr) => {
    if (!dateStr) return "";
    return new Date(dateStr).toLocaleString("en-NG", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
    });
};

const getBadge = (stage) => {
    if (stage === "payment_held") return { text: "Ship it", className: "badgeAmber" };
    if (stage === "shipped") return { text: "Shipped", className: "badgePurple" };
    if (stage === "delivered") return { text: "Delivered", className: "badgePurple" };
    if (stage === "released") return { text: "Completed", className: "badgeGreen" };
    if (stage === "disputed") return { text: "Dispute", className: "badgeRed" };
    if (stage === "refunded") return { text: "Refunded", className: "badgeGrey" };
    return null;
};

const getTitle = (order) => {
    const items = order.orderedProductSnapshot || [];
    if (items.length === 0) return "Order";
    if (items.length === 1) return items[0].name;
    return `${items[0].name} +${items.length - 1} more`;
};

const SellerInboxPage = () => {
    const navigate = useNavigate();
    const [conversations, setConversations] = useState([]);
    const [tab, setTab] = useState("toShip");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchInbox = useCallback(async () => {
        setError("");
        setLoading(true);
        const data = await getSellerInbox();

        if (data.error) {
            setError("Could not load your orders.");
        } else {
            setConversations(data.conversations || []);
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        fetchInbox();
    }, [fetchInbox]);

    const counts = { toShip: 0, shipped: 0, completed: 0, disputed: 0 };
    conversations.forEach((order) => {
        const key = getTabForStage(order.orderStage);
        if (key) counts[key] += 1;
    });

    const visible = conversations.filter((order) => getTabForStage(order.orderStage) === tab);

    // orders that must be shipped soonest come first
    if (tab === "toShip") {
        visible.sort((a, b) => new Date(a.shipDeadlineAt || 0) - new Date(b.shipDeadlineAt || 0));
    }

    const openOrder = (id) => navigate(`/dashboard/chat/${id}`);

    return (
        <div className={styles.page}>
            <div className={styles.tabs}>
                {TABS.map((item) => (
                    <button
                        key={item.key}
                        className={tab === item.key ? `${styles.tabBtn} ${styles.tabActive}` : styles.tabBtn}
                        onClick={() => setTab(item.key)}
                    >
                        {item.label}
                        {counts[item.key] > 0 ? (
                            <span className={item.key === "toShip" ? `${styles.tabCount} ${styles.tabCountAlert}` : styles.tabCount}>
                                {counts[item.key]}
                            </span>
                        ) : null}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className={styles.list}>
                    {[1, 2, 3].map((n) => (
                        <div key={n} className={`${styles.item} ${styles.skeleton}`} />
                    ))}
                </div>
            ) : null}

            {!loading && error ? (
                <div className={styles.state}>
                    <p className={styles.errorText}>{error}</p>
                    <button className={styles.retryBtn} onClick={fetchInbox}>
                        Try again
                    </button>
                </div>
            ) : null}

            {!loading && !error && visible.length === 0 ? (
                <div className={styles.state}>
                    <p className={styles.emptyText}>{EMPTY_TEXT[tab]}</p>
                </div>
            ) : null}

            {!loading && !error && visible.length > 0 ? (
                <div className={styles.list}>
                    {visible.map((order) => {
                        const badge = getBadge(order.orderStage);
                        const firstImage = order.orderedProductSnapshot?.[0]?.image;
                        const total = (order.amount || 0) + (order.shippingDetails?.deliveryFee || 0);

                        return (
                            <div
                                key={order._id}
                                className={styles.item}
                                role="button"
                                tabIndex={0}
                                onClick={() => openOrder(order._id)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") openOrder(order._id);
                                }}
                            >
                                {firstImage ? (
                                    <img src={firstImage} alt="" className={styles.photo} />
                                ) : (
                                    <span className={styles.photoEmpty} />
                                )}

                                <div className={styles.info}>
                                    <p className={styles.productName}>{getTitle(order)}</p>
                                    <p className={styles.meta}>
                                        {`#${String(order._id).slice(-6).toUpperCase()} · ${order.buyerName || "Buyer"} · ${formatTime(order.paidAt || order.updatedAt)}`}
                                    </p>
                                    {order.orderStage === "payment_held" && order.shipDeadlineAt ? (
                                        <p className={styles.deadline}>Ship by {formatDeadline(order.shipDeadlineAt)}</p>
                                    ) : null}
                                </div>

                                <div className={styles.side}>
                                    <p className={styles.amount}>{formatMoney(total)}</p>
                                    {badge ? <span className={`${styles.badge} ${styles[badge.className]}`}>{badge.text}</span> : null}
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : null}
        </div>
    );
};

export default SellerInboxPage;