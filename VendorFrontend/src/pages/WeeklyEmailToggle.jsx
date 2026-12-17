import { useState, useEffect } from "react";
import { setWeeklyReportEmail } from "../api/api";
import styles from "./WeeklyEmailToggle.module.css";

// the seller chooses whether the weekly report is emailed on Mondays
const WeeklyEmailToggle = ({ on }) => {
    const [checked, setChecked] = useState(!!on);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    // the dashboard knows the saved choice only after it has loaded
    useEffect(() => {
        setChecked(!!on);
    }, [on]);

    const handleChange = async (wanted) => {
        setSaving(true);
        setError("");
        const data = await setWeeklyReportEmail(wanted);
        setSaving(false);

        if (data.error) {
            setError(data.error);
            return;
        }

        setChecked(!!data.emailOn);
    };

    // once it is on, it shrinks to one quiet line so it does not take dashboard space
    return checked ? (
        <div className={styles.quiet}>
            <p className={styles.quietText}>Monday sales report email is on</p>
            <button className={styles.linkBtn} onClick={() => handleChange(false)} disabled={saving}>
                {saving ? "Saving..." : "Turn off"}
            </button>
            {error ? <p className={styles.errorText}>{error}</p> : null}
        </div>
    ) : (
        <div className={styles.card}>
            <p className={styles.title}>Weekly sales report</p>
            <p className={styles.text}>Get last week's sales in your email every Monday.</p>
            <button className={styles.onBtn} onClick={() => handleChange(true)} disabled={saving}>
                {saving ? "Saving..." : "Turn on"}
            </button>
            {error ? <p className={styles.errorText}>{error}</p> : null}
        </div>
    );
};

export default WeeklyEmailToggle;