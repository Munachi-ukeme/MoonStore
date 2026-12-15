import { useState, useEffect } from "react";
import { getRevenueSummaryAdmin } from "../api/api";
import DateRangeFilter from "../adminComponent/DateRangeFilter";
import styles from "./AdminRevenuePage.module.css";

const naira = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

const AdminRevenuePage = () => {
    const [range, setRange] = useState({ start: "", end: "" });
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setError("");
            const result = await getRevenueSummaryAdmin(range.start, range.end);

            // an older answer arriving late must never replace a newer one
            if (cancelled) return;

            if (result.error) {
                setError(result.error);
                return;
            }

            setData(result);
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [range.start, range.end, attempt]);

    const handleRangeChange = (start, end) => {
        setRange({ start, end });
    };

    const averageOrder = data && data.orderCount > 0 ? Math.round(data.gmv / data.orderCount) : 0;

    return (
        <div className={styles.page}>
            <div className={styles.header}>
                <div>
                    <h1 className={styles.title}>Revenue</h1>
                    <p className={styles.subtitle}>What MoonStore has earned from paid orders</p>
                </div>

                <DateRangeFilter onChange={handleRangeChange} />
            </div>

            {error ? (
                <div className={styles.errorBox}>
                    <p className={styles.errorText}>{error}</p>
                    <button className={styles.retryBtn} onClick={() => setAttempt((n) => n + 1)}>
                        Try again
                    </button>
                </div>
            ) : null}

            {data ? (
                <div className={styles.cards}>
                    <div className={`${styles.card} ${styles.hero}`}>
                        <p className={styles.label}>Our revenue</p>
                        <p className={styles.heroValue}>{naira(data.totalRevenue)}</p>
                        <p className={styles.hint}>Platform fees from {data.orderCount} paid orders</p>
                    </div>

                    <div className={styles.card}>
                        <p className={styles.label}>Sales (GMV)</p>
                        <p className={styles.value}>{naira(data.gmv)}</p>
                        <p className={styles.hint}>Total value of paid orders</p>
                    </div>

                    <div className={styles.card}>
                        <p className={styles.label}>Paid orders</p>
                        <p className={styles.value}>{data.orderCount}</p>
                        <p className={styles.hint}>In this period</p>
                    </div>

                    <div className={styles.card}>
                        <p className={styles.label}>Average order</p>
                        <p className={styles.value}>{naira(averageOrder)}</p>
                        <p className={styles.hint}>Sales divided by orders</p>
                    </div>
                </div>
            ) : null}

            {!data && !error ? <p className={styles.state}>Loading revenue...</p> : null}
        </div>
    );
};

export default AdminRevenuePage;