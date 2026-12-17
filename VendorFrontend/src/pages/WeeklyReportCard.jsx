import { useState, useEffect } from "react";
import { getWeeklyReport, setWeeklyReportEmail } from "../api/api";
import styles from "./WeeklyReportCard.module.css";

const formatMoney = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

const formatDay = (dateKey) => {
    return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString("en-NG", {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
    });
};

const WeeklyReportCard = () => {
    const [week, setWeek] = useState("this");
    const [report, setReport] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);
    const [emailOn, setEmailOn] = useState(false);
    const [saving, setSaving] = useState(false);
    const [emailError, setEmailError] = useState("");

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setError("");
            const data = await getWeeklyReport(week);

            if (cancelled) return;

            if (data.error) {
                setError(data.error);
            } else {
                setReport(data);
                setEmailOn(!!data.emailOn);
            }
            setLoading(false);
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [week, attempt]);

    const handleEmailChange = async (event) => {
        const wanted = event.target.checked;

        setSaving(true);
        setEmailError("");
        const data = await setWeeklyReportEmail(wanted);
        setSaving(false);

        if (data.error) {
            setEmailError(data.error);
            return;
        }

        setEmailOn(!!data.emailOn);
    };

    const isCurrent = week === "this";

    return (
        <div className={styles.card}>
            <div className={styles.top}>
                <div>
                    <p className={styles.title}>Your week</p>
                    {report ? (
                        <p className={styles.range}>
                            {formatDay(report.weekStart)} to {formatDay(report.weekEnd)}
                            {isCurrent ? " (so far)" : ""}
                        </p>
                    ) : null}
                </div>

                <div className={styles.tabs}>
                    <button
                        type="button"
                        className={isCurrent ? styles.tabActive : styles.tab}
                        onClick={() => setWeek("this")}
                    >
                        This week
                    </button>
                    <button
                        type="button"
                        className={isCurrent ? styles.tab : styles.tabActive}
                        onClick={() => setWeek("last")}
                    >
                        Last week
                    </button>
                </div>
            </div>

            {error ? (
                <div className={styles.errorBox}>
                    <p className={styles.errorText}>{error}</p>
                    <button type="button" className={styles.retryBtn} onClick={() => setAttempt((n) => n + 1)}>
                        Try again
                    </button>
                </div>
            ) : null}

            {loading && !report ? <p className={styles.note}>Loading your week...</p> : null}

            {report && !error ? (
                <div className={loading ? styles.fading : styles.body}>
                    <div className={styles.moneyRow}>
                        <div className={styles.moneyTile}>
                            <p className={styles.tileLabel}>Paid to your bank</p>
                            <p className={styles.moneyPaid}>{formatMoney(report.paidToBank)}</p>
                            <p className={styles.tileNote}>
                                {report.paidCount === 1 ? "1 payout" : `${report.paidCount} payouts`}
                            </p>
                        </div>
                        <div className={styles.moneyTile}>
                            <p className={styles.tileLabel}>Held in escrow</p>
                            <p className={styles.moneyHeld}>{formatMoney(report.heldInEscrow)}</p>
                            <p className={styles.tileNote}>
                                {report.heldCount === 1 ? "1 order" : `${report.heldCount} orders`} waiting for delivery
                            </p>
                        </div>
                    </div>

                    <div className={styles.statsRow}>
                        <div className={styles.stat}>
                            <p className={styles.statValue}>{report.visitors}</p>
                            <p className={styles.statLabel}>Visitors</p>
                        </div>
                        <div className={styles.stat}>
                            <p className={styles.statValue}>{report.orders}</p>
                            <p className={styles.statLabel}>Orders</p>
                        </div>
                        <div className={styles.stat}>
                            <p className={styles.statValue}>{report.conversion}%</p>
                            <p className={styles.statLabel}>Conversion</p>
                        </div>
                    </div>

                    {report.bestSeller ? (
                        <div className={styles.best}>
                            {report.bestSeller.image ? (
                                <img src={report.bestSeller.image} alt={report.bestSeller.name} className={styles.bestImg} />
                            ) : (
                                <span className={styles.bestImgEmpty} />
                            )}
                            <div className={styles.bestInfo}>
                                <p className={styles.tileLabel}>Best seller</p>
                                <p className={styles.bestName}>{report.bestSeller.name}</p>
                                <p className={styles.tileNote}>
                                    {report.bestSeller.units} sold · {formatMoney(report.bestSeller.revenue)}
                                </p>
                            </div>
                        </div>
                    ) : null}

                    <p className={styles.message}>{report.message}</p>

                    <label className={styles.emailRow}>
                        <input
                            type="checkbox"
                            checked={emailOn}
                            onChange={handleEmailChange}
                            disabled={saving}
                        />
                        <span>Email me this report every Monday</span>
                    </label>
                    {emailError ? <p className={styles.errorText}>{emailError}</p> : null}
                </div>
            ) : null}
        </div>
    );
};

export default WeeklyReportCard;