import { useState, useEffect } from "react";
import { getInsightsAdmin } from "../api/api";
import InsightsView from "../adminComponent/InsightsView";
import styles from "./AdminInsightsPage.module.css";

const AdminInsightsPage = () => {
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setError("");
            const result = await getInsightsAdmin();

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
    }, [attempt]);

    return (
        <div className={styles.page}>
            <div className={styles.header}>
                <div>
                    <h1 className={styles.title}>Insights</h1>
                    <p className={styles.subtitle}>
                        {data ? `Updated ${new Date(data.generatedAt).toLocaleString("en-NG")}` : "How MoonStore is doing"}
                    </p>
                </div>

                <button className={styles.refreshBtn} onClick={() => setAttempt((n) => n + 1)}>
                    Refresh
                </button>
            </div>

            {error ? (
                <div className={styles.errorBox}>
                    <p className={styles.errorText}>{error}</p>
                    <button className={styles.refreshBtn} onClick={() => setAttempt((n) => n + 1)}>
                        Try again
                    </button>
                </div>
            ) : null}

            {data ? <InsightsView data={data} /> : null}

            {!data && !error ? <p className={styles.state}>Loading insights...</p> : null}
        </div>
    );
};

export default AdminInsightsPage;