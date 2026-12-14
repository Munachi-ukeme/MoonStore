import { useState, useEffect, useCallback } from "react";
import { getAnalyticsSummary } from "../api/api";
import styles from "./AnalyticsSection.module.css";

const PERIOD_OPTIONS = [
    { value: "today", label: "Today" },
    { value: "week", label: "This week" },
    { value: "month", label: "This month" },
    { value: "last_month", label: "Last month" },
    { value: "year", label: "This year" },
    { value: "last_year", label: "Last year" },
];

const naira = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

const AnalyticsSection = () => {
    const [period, setPeriod] = useState("month");
    const [data, setData] = useState(null);
    const [error, setError] = useState("");

    const fetchAnalytics = useCallback(async () => {
        setError("");
        const result = await getAnalyticsSummary(period);

        if (result.error) {
            setError("Could not load your sales.");
            return;
        }

        setData(result);
    }, [period]);

    useEffect(() => {
        fetchAnalytics();
    }, [fetchAnalytics]);

    const cards = data
        ? [
              { label: "Total sales", value: naira(data.totalSales), hint: "Everything buyers paid for" },
              { label: "Held in escrow", value: naira(data.heldInEscrow), hint: "Released after delivery" },
              { label: "Released to you", value: naira(data.releasedToYou), hint: "Sent to your bank account" },
              { label: "Paid orders", value: data.productsSold, hint: "Orders buyers paid for" },
          ]
        : [];

    const hasProblems = data && (data.disputedCount > 0 || data.refundedCount > 0);

    return (
        <div className={styles.wrapper}>
            <div className={styles.header}>
                <p className={styles.title}>Sales</p>
                <select className={styles.periodSelect} value={period} onChange={(e) => setPeriod(e.target.value)}>
                    {PERIOD_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                            {option.label}
                        </option>
                    ))}
                </select>
            </div>

            {error ? (
                <div className={styles.errorBox}>
                    <p className={styles.errorText}>{error}</p>
                    <button className={styles.retryBtn} onClick={fetchAnalytics}>
                        Try again
                    </button>
                </div>
            ) : null}

            {!data && !error ? (
                <div className={styles.cards}>
                    {[1, 2, 3, 4].map((n) => (
                        <div key={n} className={`${styles.card} ${styles.skeleton}`} />
                    ))}
                </div>
            ) : null}

            {data ? (
                <div className={styles.cards}>
                    {cards.map((card) => (
                        <div key={card.label} className={styles.card}>
                            <p className={styles.cardLabel}>{card.label}</p>
                            <p className={styles.cardValue}>{card.value}</p>
                            <p className={styles.cardHint}>{card.hint}</p>
                        </div>
                    ))}
                </div>
            ) : null}

            {hasProblems ? (
                <div className={styles.problems}>
                    {data.disputedCount > 0 ? (
                        <p className={styles.problemRow}>
                            <span className={styles.dotWarn} />
                            {data.disputedCount} disputed · {naira(data.disputedAmount)}
                        </p>
                    ) : null}
                    {data.refundedCount > 0 ? (
                        <p className={styles.problemRow}>
                            <span className={styles.dotMuted} />
                            {data.refundedCount} refunded · {naira(data.refundedAmount)}
                        </p>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
};

export default AnalyticsSection;