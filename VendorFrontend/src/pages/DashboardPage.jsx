import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate, useLocation } from "react-router-dom";
import { getDashboardOverview } from "../api/api";
import AnalyticsSection from "./AnalyticsSection";
import SalesChart from "./SalesChart";
import PeriodPicker, { PERIODS } from "./PeriodPicker";
import styles from "./DashboardPage.module.css";

const naira = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

function DashboardPage() {
    const { seller } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const storeLink = `moonstore.ng/${seller?.slug || ""}`;
    const isInactive = !seller?.isActive;

    const [overview, setOverview] = useState(null);
    const [period, setPeriod] = useState("7d");
    const [range, setRange] = useState({ from: "", to: "" });
    const [attempt, setAttempt] = useState(0);
    const [error, setError] = useState("");
    const [copied, setCopied] = useState(false);
    const [showWelcomePopup, setShowWelcomePopup] = useState(false);

    // the welcome popup shows only right after signup
    useEffect(() => {
        if (location.state?.justSignedUp) {
            setShowWelcomePopup(true);
        }
    }, [location.state]);

    // loads again whenever the period changes. A slow old answer can never replace a newer one
    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setError("");
            const data = await getDashboardOverview(period, range.from, range.to);

            if (cancelled) return;

            if (data.error) {
                setError(data.error);
                return;
            }

            setOverview(data);
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [period, range, attempt]);

    const handleCopyLink = () => {
        navigator.clipboard.writeText(`https://${storeLink}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleVisitStore = () => {
        window.open(`https://${storeLink}`, "_blank");
    };

    // "Pick dates": the seller chose their own first and last day
    const handleRangeApply = (from, to) => {
        setRange({ from, to });
        setPeriod("custom");
    };

    const handleGoToSettings = () => {
        setShowWelcomePopup(false);
        navigate("/dashboard/settings");
    };

    // numbers for the chosen period. While a new period loads, the cards show their loading state
    const sameRange = period !== "custom" || (overview && overview.from === range.from && overview.to === range.to);
    const ready = overview && overview.period === period && sameRange ? overview : null;

    const shortDate = (date) =>
        new Date(`${date}T12:00:00`).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });

    const periodPhrase =
        period === "custom"
            ? range.from === range.to
                ? shortDate(range.from)
                : `${shortDate(range.from)} to ${shortDate(range.to)}`
            : PERIODS.find((item) => item.value === period).phrase;

    return (
        <div className={styles.container}>
            {showWelcomePopup ? (
                <div className={styles.popupOverlay}>
                    <div className={styles.popup}>
                        <button className={styles.popupClose} onClick={() => setShowWelcomePopup(false)} aria-label="Close">
                            ✕
                        </button>
                        <h2 className={styles.popupTitle}>Welcome to MoonStore, {seller?.businessName}!</h2>
                        <p className={styles.popupText}>Your store is live. Here is how to get ready for your first order:</p>
                        <ol className={styles.popupSteps}>
                            <li>Open Settings and finish your store: logo, tagline, banner and delivery locations.</li>
                            <li>Turn on email notifications so you never miss an order.</li>
                            <li>Add your products with clear photos, clean titles and the right price. You can create categories as you add them.</li>
                            <li>Paste the product link whenever you post a product online, so buyers can order directly from your store.</li>
                            <li>Share your store link on your social media bio.</li>
                        </ol>
                        <button className={styles.popupBtn} onClick={handleGoToSettings}>
                            Go to Settings
                        </button>
                    </div>
                </div>
            ) : null}

            <div className={styles.header}>
                <div>
                    <h2 className={styles.welcomeTitle}>Hi, {seller?.businessName || "Seller"}</h2>
                    <p className={isInactive ? styles.inactiveStatus : styles.activeStatus}>
                        {isInactive ? "Your store is inactive" : "Your store is live"}
                    </p>
                </div>

                <button className={styles.visitBtn} onClick={handleVisitStore} disabled={isInactive}>
                    Visit store
                </button>
            </div>

            {isInactive ? (
                <p className={styles.inactiveBar}>Your store is inactive. Please contact support to fix it.</p>
            ) : null}

            <PeriodPicker period={period} onChange={setPeriod} onRangeApply={handleRangeApply} />

            {error ? (
                <div className={styles.card}>
                    <p className={styles.errorText}>{error}</p>
                    <button className={styles.retryBtn} onClick={() => setAttempt((n) => n + 1)}>
                        Try again
                    </button>
                </div>
            ) : null}

            <div className={styles.grid}>
                <div className={styles.areaShip}>
                    {overview && overview.toShip > 0 ? (
                        <div className={`${styles.card} ${styles.shipCard}`}>
                            <p className={styles.shipNumber}>{overview.toShip}</p>
                            <p className={styles.shipTitle}>{overview.toShip === 1 ? "order to ship" : "orders to ship"}</p>
                            <p className={styles.cardText}>
                                These are paid. Buyers are refunded automatically if an order is not shipped in time.
                            </p>
                            <button className={styles.primaryBtn} onClick={() => navigate("/dashboard/inbox")}>
                                Open orders
                            </button>
                        </div>
                    ) : (
                        <div className={styles.card}>
                            <p className={styles.cardTitle}>{overview ? "All caught up" : "Orders to ship"}</p>
                            <p className={styles.cardText}>
                                {overview ? "No paid orders are waiting to ship." : "Checking your orders..."}
                            </p>
                        </div>
                    )}
                </div>

                <div className={styles.areaMoney}>
                    <AnalyticsSection overview={ready} />
                </div>

                <div className={styles.areaChart}>
                    <SalesChart overview={ready} />
                </div>

                <div className={styles.areaBest}>
                    <div className={styles.card}>
                        <p className={styles.cardTitle}>Best-selling products · {periodPhrase}</p>

                        {ready && ready.bestSellers.length > 0 ? (
                            <div className={styles.bestList}>
                                {ready.bestSellers.map((item, index) => (
                                    <div key={item.productId || index} className={styles.bestRow}>
                                        <span className={styles.rank}>{index + 1}</span>
                                        {item.image ? (
                                            <img src={item.image} alt={item.name} className={styles.bestImg} />
                                        ) : (
                                            <span className={styles.bestImgEmpty} />
                                        )}
                                        <div className={styles.bestInfo}>
                                            <p className={styles.bestName}>{item.name}</p>
                                            <p className={styles.bestMeta}>{item.units} sold</p>
                                        </div>
                                        <p className={styles.bestRevenue}>{naira(item.revenue)}</p>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className={styles.cardText}>{ready ? "No sales in this period yet." : "Loading..."}</p>
                        )}
                    </div>
                </div>

                <div className={styles.areaLink}>
                    <div className={styles.card}>
                        <p className={styles.cardTitle}>Your store link</p>
                        <div className={styles.linkRow}>
                            <p className={styles.linkText}>{storeLink}</p>
                            <button className={styles.copyBtn} onClick={handleCopyLink}>
                                {copied ? "Copied" : "Copy"}
                            </button>
                        </div>
                        <p className={styles.cardText}>Put this link in your Instagram and WhatsApp bio so buyers can order directly.</p>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default DashboardPage;