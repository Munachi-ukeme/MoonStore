import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { IoArrowBack, IoBagHandleOutline } from "react-icons/io5";
import { getBuyerConversations } from "../api/api";
import { getSavedEmail } from "../utils/session";
import BuyerLogin from "./BuyerLogin";
import BuyerInstall from "./BuyerInstall";
import PushPrompt from "../pages/PushPrompt";
import styles from "./BuyerDashboard.module.css";

// what the buyer sees for each stage of an order
const STAGE_BADGES = {
    awaiting_payment: { label: "Unpaid", tone: "amber" },
    expired: { label: "Expired", tone: "grey" },
    payment_held: { label: "Paid", tone: "green" },
    shipped: { label: "Shipped", tone: "purple" },
    delivered: { label: "Delivered", tone: "purple" },
    released: { label: "Completed", tone: "green" },
    disputed: { label: "Dispute", tone: "red" },
    refunded: { label: "Refunded", tone: "grey" },
};

const TONE_CLASS = {
    amber: styles.amber,
    grey: styles.grey,
    green: styles.green,
    purple: styles.purple,
    red: styles.red,
};

const formatDate = (value) => {
    if (!value) return "";

    return new Date(value).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
};

// orders that are finished do not need notifications any more
const FINISHED_STAGES = ["released", "refunded", "expired"];

const BuyerDashboard = () => {
    const navigate = useNavigate();
    const [email, setEmail] = useState(getSavedEmail());
    const [conversations, setConversations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        // not logged in yet: the login card is shown instead
        if (!email) return;

        const loadConversations = async () => {
            setLoading(true);
            setError("");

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
    }, [email, attempt]);

    const handleLoggedIn = () => {
        setEmail(getSavedEmail());
        setAttempt((n) => n + 1);
    };

    // forgets this buyer on this phone
    const handleLogout = () => {
        localStorage.removeItem("moonstore_buyer_email");
        localStorage.removeItem("moonstore_session_ids");
        localStorage.removeItem("moonstore_session_id");
        setConversations([]);
        setEmail(null);
    };

    const activeOrders = conversations
        .filter((conv) => !FINISHED_STAGES.includes(conv.orderStage))
        .map((conv) => ({ conversationId: conv._id, sessionId: conv.buyerSessionId }));

    const renderBadge = (stage) => {
        const badge = STAGE_BADGES[stage] || { label: "New", tone: "purple" };

        return <span className={`${styles.badge} ${TONE_CLASS[badge.tone]}`}>{badge.label}</span>;
    };

    const renderContent = () => {
        if (loading) {
            return (
                <div className={styles.list}>
                    {[1, 2, 3].map((n) => (
                        <div key={n} className={styles.skeletonRow} />
                    ))}
                </div>
            );
        }

        if (error) {
            return (
                <div className={styles.emptyState}>
                    <p className={styles.errorText}>{error}</p>
                    <button className={styles.retryBtn} onClick={() => setAttempt((n) => n + 1)}>
                        Try again
                    </button>
                </div>
            );
        }

        if (conversations.length === 0) {
            return (
                <div className={styles.emptyState}>
                    <IoBagHandleOutline className={styles.emptyIcon} aria-hidden="true" />
                    <p className={styles.emptyTitle}>No orders yet</p>
                    <p className={styles.emptyText}>Visit any MoonStore seller and place an order to start shopping.</p>
                </div>
            );
        }

        return (
            <div className={styles.list}>
                {conversations.map((conv) => (
                    <div key={conv._id} className={styles.row}>
                        <div className={styles.rowInfo}>
                            <p className={styles.sellerName}>{conv.sellerId?.businessName}</p>
                            <p className={styles.productName}>{conv.productIds?.[0]?.name}</p>
                            <p className={styles.meta}>
                                {formatDate(conv.createdAt)}
                                {conv.amount ? ` · ₦${Number(conv.amount).toLocaleString("en-NG")}` : ""}
                            </p>
                        </div>

                        <div className={styles.rowRight}>
                            {renderBadge(conv.orderStage)}
                            <button
                                className={styles.viewBtn}
                                onClick={() =>
                                    navigate(`/${conv.sellerId?.slug}/chat/${conv._id}`, {
                                        state: { sessionId: conv.buyerSessionId },
                                    })
                                }
                            >
                                Open chat
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        );
    };

    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <div className={styles.headerInner}>
                    <button className={styles.backBtn} onClick={() => navigate(-1)} aria-label="Go back">
                        <IoArrowBack />
                    </button>
                    <h1 className={styles.title}>All Orders</h1>
                </div>
            </header>

            <main className={styles.content}>
                {email ? (
                    <>
                        <div className={styles.extras}>
                            <PushPrompt role="buyer" orders={activeOrders} />
                            <BuyerInstall />
                        </div>

                        {renderContent()}

                        <button className={styles.logoutBtn} onClick={handleLogout}>
                            Log out of this phone
                        </button>
                    </>
                ) : (
                    <BuyerLogin onDone={handleLoggedIn} />
                )}
            </main>
        </div>
    );
};

export default BuyerDashboard;