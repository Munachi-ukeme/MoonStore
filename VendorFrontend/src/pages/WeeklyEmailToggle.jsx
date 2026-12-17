import { useState, useEffect } from "react";
import { setWeeklyReportEmail } from "../api/api";
import styles from "./WeeklyEmailToggle.module.css";

// one small switch: the seller chooses whether the weekly report is emailed on Mondays
const WeeklyEmailToggle = ({ on }) => {
    const [checked, setChecked] = useState(!!on);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    // the dashboard knows the saved choice only after it has loaded
    useEffect(() => {
        setChecked(!!on);
    }, [on]);

    const handleChange = async (event) => {
        const wanted = event.target.checked;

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

    return (
        <div className={styles.card}>
            <label className={styles.row}>
                <input type="checkbox" checked={checked} onChange={handleChange} disabled={saving} />
                <span className={styles.text}>Email me my sales report every Monday</span>
            </label>
            {error ? <p className={styles.errorText}>{error}</p> : null}
        </div>
    );
};

export default WeeklyEmailToggle;