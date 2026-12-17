import styles from "./DashboardStats.module.css";

const naira = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

// a missing count shows as 0, never as "undefined"
const plural = (count, one, many) => {
    const n = Number(count) || 0;
    return `${n} ${n === 1 ? one : many}`;
};

// the money and the three numbers a seller checks first. "overview" is null while loading
const DashboardStats = ({ overview, periodPhrase }) => {
    const money = overview ? overview.money : null;
    const totals = overview ? overview.totals : null;

    return (
        <div className={styles.wrap}>
            <div className={styles.hero}>
                <div className={styles.heroMain}>
                    <p className={styles.label}>Received in your bank</p>
                    <p className={styles.bigValue}>{money ? naira(money.paidToBank) : "-"}</p>
                    <p className={styles.sub}>
                        {money ? `${plural(money.paidCount, "payout", "payouts")} · ${periodPhrase}` : "Loading..."}
                    </p>
                </div>

                <div className={styles.heroSide}>
                    <p className={styles.label}>Waiting in escrow</p>
                    <p className={styles.sideValue}>{money ? naira(money.heldInEscrow) : "-"}</p>
                    <p className={styles.sub}>
                        {money ? `${plural(money.heldCount, "order", "orders")} waiting for delivery` : "Loading..."}
                    </p>
                </div>
            </div>

            {money && money.disputedCount > 0 ? (
                <p className={styles.disputeNote}>
                    {plural(money.disputedCount, "order is", "orders are")} in dispute. Check your orders.
                </p>
            ) : null}

            <div className={styles.statsRow}>
                <div className={styles.stat}>
                    <p className={styles.statValue}>{totals ? totals.orders : "-"}</p>
                    <p className={styles.statLabel}>Orders</p>
                </div>
                <div className={styles.stat}>
                    <p className={styles.statValue}>{totals ? totals.visitors : "-"}</p>
                    <p className={styles.statLabel}>Visitors</p>
                </div>
                <div className={styles.stat}>
                    <p className={styles.statValue}>{totals ? `${totals.conversion}%` : "-"}</p>
                    <p className={styles.statLabel}>Visitors who bought</p>
                </div>
            </div>
        </div>
    );
};

export default DashboardStats;