import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { getDisputedConversationsAdmin } from "../api/api";
import { CATEGORY_LABELS } from "../utils/disputeLabels";
import styles from "./AdminDisputesPage.module.css";

const DAY_MS = 24 * 60 * 60 * 1000;
const SLOW_AFTER_DAYS = 3; // the daily admin reminder email also starts at 3 days

const formatDate = (value) => {
    if (!value) return "—";

    return new Date(value).toLocaleDateString("en-NG", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
};

const daysOpen = (value) => {
    if (!value) return 0;

    return Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / DAY_MS));
};

const AdminDisputesPage = () => {
    const [disputes, setDisputes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let cancelled = false;

        const loadDisputes = async () => {
            setLoading(true);
            setError("");
            const data = await getDisputedConversationsAdmin();

            if (cancelled) return;

            if (data.error) {
                setError(data.error);
            } else {
                setDisputes(data.disputes || []);
            }

            setLoading(false);
        };

        loadDisputes();

        return () => {
            cancelled = true;
        };
    }, [attempt]);

    return (
        <div className={styles.page}>
            <div className={styles.header}>
                <div>
                    <h1 className={styles.title}>Disputes</h1>
                    <p className={styles.subtitle}>
                        {disputes.length === 0 ? "Orders where money is on hold because of a problem" : `${disputes.length} open`}
                    </p>
                </div>

                <button className={styles.ghostBtn} onClick={() => setAttempt((n) => n + 1)}>
                    Refresh
                </button>
            </div>

            {error ? (
                <div className={styles.errorBox}>
                    <p className={styles.errorText}>{error}</p>
                    <button className={styles.ghostBtn} onClick={() => setAttempt((n) => n + 1)}>
                        Try again
                    </button>
                </div>
            ) : null}

            {loading && !error ? <p className={styles.stateText}>Loading disputes...</p> : null}

            {!loading && !error && disputes.length === 0 ? (
                <div className={styles.emptyBox}>
                    <p className={styles.emptyTitle}>No open disputes</p>
                    <p className={styles.stateText}>Everything is running smoothly.</p>
                </div>
            ) : null}

            <div className={styles.list}>
                {disputes.map((d) => {
                    const days = daysOpen(d.dispute?.raisedAt);
                    const isSlow = days >= SLOW_AFTER_DAYS;

                    return (
                        <Link key={d._id} to={`/admin/disputes/${d._id}`} className={styles.card}>
                            <div className={styles.cardHeader}>
                                <p className={styles.sellerName}>{d.sellerId?.businessName || "Unknown seller"}</p>
                                <span className={isSlow ? styles.ageSlow : styles.age}>
                                    {days === 0 ? "Opened today" : `Open ${days} day${days === 1 ? "" : "s"}`}
                                </span>
                            </div>

                            <p className={styles.sellerMeta}>
                                /{d.sellerId?.slug} · {d.sellerId?.email} · {d.sellerId?.whatsappNumber}
                            </p>

                            <span className={styles.tag}>{CATEGORY_LABELS[d.dispute?.category] || CATEGORY_LABELS.other}</span>

                            <p className={styles.reason}>{d.dispute?.reason || "No reason given"}</p>

                            <div className={styles.footer}>
                                <p className={styles.buyerMeta}>
                                    {d.buyerName || "—"} · {d.buyerEmail || "no email"}
                                </p>
                                <p className={styles.amount}>₦{(d.amount || 0).toLocaleString("en-NG")}</p>
                            </div>

                            <p className={styles.date}>Raised {formatDate(d.dispute?.raisedAt)}</p>
                        </Link>
                    );
                })}
            </div>
        </div>
    );
};

export default AdminDisputesPage;