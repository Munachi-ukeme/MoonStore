import styles from "./PeriodPicker.module.css";

// "phrase" finishes sentences like "Best-selling products · last 7 days"
export const PERIODS = [
    { value: "today", label: "Today", phrase: "today" },
    { value: "7d", label: "7 days", phrase: "last 7 days" },
    { value: "30d", label: "30 days", phrase: "last 30 days" },
    { value: "month", label: "This month", phrase: "this month" },
    { value: "last_month", label: "Last month", phrase: "last month" },
];

const PeriodPicker = ({ period, onChange }) => (
    <div className={styles.row} role="group" aria-label="Choose a period">
        {PERIODS.map((item) => (
            <button
                key={item.value}
                className={item.value === period ? `${styles.chip} ${styles.chipActive}` : styles.chip}
                onClick={() => onChange(item.value)}
                aria-pressed={item.value === period}
            >
                {item.label}
            </button>
        ))}
    </div>
);

export default PeriodPicker;