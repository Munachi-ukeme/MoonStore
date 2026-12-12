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
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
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
  conversations.forEach((c) => {
    const key = getTabForStage(c.orderStage);
    if (key) counts[key] += 1;
  });

  const visible = conversations.filter((c) => getTabForStage(c.orderStage) === tab);

  // orders that must be shipped soonest come first
  if (tab === "toShip") {
    visible.sort((a, b) => new Date(a.shipDeadlineAt || 0) - new Date(b.shipDeadlineAt || 0));
  }

  const getTitle = (c) => {
    const items = c.orderedProductSnapshot || [];
    if (items.length === 0) return "Order";
    if (items.length === 1) return items[0].name;
    return `${items[0].name} +${items.length - 1} more`;
  };

  if (loading) return <div className={styles.loading}>Loading your orders...</div>;

  if (error) {
    return (
      <div className={styles.error}>
        <p>{error}</p>
        <button className={styles.retryBtn} onClick={fetchInbox}>
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Orders</h1>
      </div>

      <div className={styles.tabs}>
        {TABS.map((t) => (
          <button
            key={t.key}
            className={`${styles.tabBtn} ${tab === t.key ? styles.tabActive : ""}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
            {counts[t.key] > 0 ? (
              <span className={`${styles.tabCount} ${t.key === "toShip" ? styles.tabCountAlert : ""}`}>
                {counts[t.key]}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className={styles.empty}>{EMPTY_TEXT[tab]}</div>
      ) : (
        <div className={styles.list}>
          {visible.map((c) => {
            const badge = getBadge(c.orderStage);
            const firstImage = c.orderedProductSnapshot?.[0]?.image;

            return (
              <div
                key={c._id}
                className={styles.item}
                onClick={() => navigate(`/dashboard/chat/${c._id}`)}
              >
                <div className={styles.avatar}>
                  {firstImage ? (
                    <img src={firstImage} alt="" className={styles.avatarImg} />
                  ) : (
                    <span>🛍️</span>
                  )}
                </div>
                <div className={styles.info}>
                  <div className={styles.topRow}>
                    <span className={styles.productName}>{getTitle(c)}</span>
                    <span className={styles.time}>{formatTime(c.paidAt || c.updatedAt)}</span>
                  </div>
                  <div className={styles.bottomRow}>
                    <span className={styles.preview}>
                      {`#${String(c._id).slice(-6).toUpperCase()} · ${c.buyerName || "Buyer"} · ${formatMoney((c.amount || 0) + (c.shippingDetails?.deliveryFee || 0))}`}
                    </span>
                    {badge ? (
                      <span className={`${styles.badge} ${styles[badge.className]}`}>{badge.text}</span>
                    ) : null}
                  </div>
                  {c.orderStage === "payment_held" && c.shipDeadlineAt ? (
                    <p className={styles.deadline}>Ship by {formatDeadline(c.shipDeadlineAt)}</p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default SellerInboxPage;