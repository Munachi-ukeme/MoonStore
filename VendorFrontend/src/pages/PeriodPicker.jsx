import { useState } from "react";
import styles from "./PeriodPicker.module.css";

// "phrase" finishes sentences like "Best-selling products · last 7 days"
export const PERIODS = [
    { value: "today", label: "Today", phrase: "today" },
    { value: "7d", label: "7 days", phrase: "last 7 days" },
    { value: "this_week", label: "This week", phrase: "this week" },
    { value: "last_week", label: "Last week", phrase: "last week" },
    { value: "30d", label: "30 days", phrase: "last 30 days" },
    { value: "month", label: "This month", phrase: "this month" },
    { value: "last_month", label: "Last month", phrase: "last month" },
    { value: "this_year", label: "This year", phrase: "this year" },
    { value: "last_year", label: "Last year", phrase: "last year" },
    { value: "custom", label: "Pick dates", phrase: "" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

// today's date in Lagos, written like 2026-12-14
const lagosToday = () => new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10);

const PeriodPicker = ({ period, onChange, onRangeApply }) => {
    const [open, setOpen] = useState(false);
    const [from, setFrom] = useState("");
    const [to, setTo] = useState("");
    const [message, setMessage] = useState("");

    const today = lagosToday();

    const handleChip = (value) => {
        setMessage("");

        if (value === "custom") {
            setOpen(true);
            return;
        }

        setOpen(false);
        onChange(value);
    };

    const handleApply = () => {
        if (!from || !to) {
            setMessage("Choose both dates.");
            return;
        }

        if (from > to) {
            setMessage("The start date must come before the end date.");
            return;
        }

        if (to > today) {
            setMessage("Dates cannot be in the future.");
            return;
        }

        if ((Date.parse(to) - Date.parse(from)) / DAY_MS > 365) {
            setMessage("Choose a range of up to 1 year.");
            return;
        }

        setMessage("");
        onRangeApply(from, to);
    };

    return (
        <div className={styles.wrapper}>
            <select
                className={styles.select}
                value={open ? "custom" : period}
                onChange={(e) => handleChip(e.target.value)}
                aria-label="Choose a period"
            >
                {PERIODS.map((item) => (
                    <option key={item.value} value={item.value}>
                        {item.label}
                    </option>
                ))}
            </select>

            <div className={styles.row} role="group" aria-label="Choose a period">
                {PERIODS.map((item) => {
                    const active = open ? item.value === "custom" : item.value === period;

                    return (
                        <button
                            key={item.value}
                            className={active ? `${styles.chip} ${styles.chipActive}` : styles.chip}
                            onClick={() => handleChip(item.value)}
                            aria-pressed={active}
                        >
                            {item.label}
                        </button>
                    );
                })}
            </div>

            {open ? (
                <div className={styles.dates}>
                    <label className={styles.dateField}>
                        <span className={styles.dateLabel}>From</span>
                        <input
                            className={styles.dateInput}
                            type="date"
                            value={from}
                            max={today}
                            onChange={(e) => setFrom(e.target.value)}
                        />
                    </label>

                    <label className={styles.dateField}>
                        <span className={styles.dateLabel}>To</span>
                        <input
                            className={styles.dateInput}
                            type="date"
                            value={to}
                            max={today}
                            onChange={(e) => setTo(e.target.value)}
                        />
                    </label>

                    <button className={styles.applyBtn} onClick={handleApply}>
                        Show
                    </button>

                    {message ? <p className={styles.message}>{message}</p> : null}
                </div>
            ) : null}
        </div>
    );
};

export default PeriodPicker;