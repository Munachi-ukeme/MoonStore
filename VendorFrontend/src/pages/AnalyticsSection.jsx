import styles from "./AnalyticsSection.module.css";

const naira = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

const countText = (count) => (count === 1 ? "1 order" : `${count} orders`);

// where the seller's money is. The period is chosen at the top of the dashboard
const AnalyticsSection = ({ overview }) => {
    if (!overview) {
        return (
            <div className={styles.wrapper}>
                <p className={styles.title}>Money</p>
                <div className={styles.cards}>
                    {[1, 2, 3, 4, 5].map((n) => (
                        <div key={n} className={n === 1 ? `${styles.card} ${styles.cardHero} ${styles.skeleton}` : `${styles.card} ${styles.skeleton}`} />
                    ))}
                </div>
            </div>
        );
    }

    const money = overview.money;

    const cards = [
        { label: "Held in escrow", value: naira(money.held), hint: "Released after delivery" },
        { label: "Released to you", value: naira(money.released), hint: "Sent to your bank account" },
        {
            label: "Disputed",
            value: naira(money.disputedAmount),
            hint: money.disputedCount > 0 ? countText(money.disputedCount) : "None",
        },
        {
            label: "Refunded",
            value: naira(money.refundedAmount),
            hint: money.refundedCount > 0 ? countText(money.refundedCount) : "None",
        },
    ];

    return (
        <div className={styles.wrapper}>
            <p className={styles.title}>Money</p>

            <div className={styles.cards}>
                <div className={`${styles.card} ${styles.cardHero}`}>
                    <p className={styles.cardLabel}>Total sales</p>
                    <p className={`${styles.cardValue} ${styles.cardValueHero}`}>{naira(overview.totals.sales)}</p>
                    <p className={styles.cardHint}>Everything buyers paid for</p>
                </div>

                {cards.map((card) => (
                    <div key={card.label} className={styles.card}>
                        <p className={styles.cardLabel}>{card.label}</p>
                        <p className={styles.cardValue}>{card.value}</p>
                        <p className={styles.cardHint}>{card.hint}</p>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default AnalyticsSection;