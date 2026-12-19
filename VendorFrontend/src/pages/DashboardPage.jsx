import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { useNavigate, useLocation } from "react-router-dom";
import { getDashboardOverview, getVerificationStatus } from "../api/api";
import DashboardStats from "./DashboardStats";
import SalesChart from "./SalesChart";
import PeriodPicker, { PERIODS } from "./PeriodPicker";
import WeeklyEmailToggle from "./WeeklyEmailToggle";
import PushPrompt from "./PushPrompt";
import { getInstallState, runInstall } from "../utils/installApp";
import VerifyModal from "./VerifyModal";
import styles from "./DashboardPage.module.css";

const HELP_LINK = "https://wa.me/2349126664419?text=Hi%20MoonStore%2C%20I%20need%20help%20setting%20up%20my%20store";

const naira = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

const DashboardPage = () => {
    const { seller, updateSeller } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const storeLink = `moonstore.ng/${seller?.slug || ""}`;
    const isInactive = !seller?.isActive;
    const isVerified = !!seller?.subaccountVerified;

    const [overview, setOverview] = useState(null);
    const [period, setPeriod] = useState("7d");
    const [range, setRange] = useState({ from: "", to: "" });
    const [attempt, setAttempt] = useState(0);
    const [error, setError] = useState("");
    const [copied, setCopied] = useState(false);
    const [showWelcomePopup, setShowWelcomePopup] = useState(false);

    // setup steps (only needed until the seller is verified)
    const [setup, setSetup] = useState(null);
    const [setupTick, setSetupTick] = useState(0);
    const [showVerify, setShowVerify] = useState(false);

    // the "install the app" step
    const [installState, setInstallState] = useState(getInstallState());

    // the welcome popup shows only right after signup
    useEffect(() => {
        if (location.state?.justSignedUp) {
            setShowWelcomePopup(true);
        }
    }, [location.state]);

    // keeps the install step up to date when the browser offers the install, or the app gets installed
    useEffect(() => {
        const refresh = () => setTimeout(() => setInstallState(getInstallState()), 0);

        window.addEventListener("beforeinstallprompt", refresh);
        window.addEventListener("appinstalled", refresh);

        return () => {
            window.removeEventListener("beforeinstallprompt", refresh);
            window.removeEventListener("appinstalled", refresh);
        };
    }, []);

    // loads again whenever the period changes. A slow old answer can never replace a newer one
    useEffect(() => {
        if (!isVerified) return;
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
    }, [isVerified, period, range, attempt]);

    // product count and verification progress
    useEffect(() => {
        if (isVerified) return;
        let cancelled = false;

        const loadSetup = async () => {
            const data = await getVerificationStatus();
            if (cancelled) return;
            if (!data.error) {
                setSetup(data);
            }
        };

        loadSetup();

        return () => {
            cancelled = true;
        };
    }, [isVerified, setupTick]);

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(`https://${storeLink}`);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            setCopied(false);
        }
    };

    const handleVisitStore = () => {
        window.open(`${window.location.origin}/${seller?.slug}`, "_blank");
    };

    // "Pick dates": the seller chose their own first and last day
    const handleRangeApply = (from, to) => {
        setRange({ from, to });
        setPeriod("custom");
    };

    const handleInstall = async () => {
        const accepted = await runInstall();
        setInstallState(accepted ? "installed" : getInstallState());
    };

    const handleGoToSettings = () => {
        setShowWelcomePopup(false);
        navigate("/dashboard/settings");
    };

    const handleVerifyDone = (updatedSeller) => {
        if (updatedSeller) {
            updateSeller(updatedSeller);
        }
        setSetupTick((n) => n + 1);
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

    const minProducts = setup ? setup.minProducts : 5;
    const productCount = setup ? setup.productCount : 0;
    const enoughProducts = productCount >= minProducts;

    // the install step is left out where the browser cannot install the app
    const showInstall = installState !== "none";
    const productStepNo = showInstall ? 3 : 2;

    const statusClass = isInactive
        ? styles.inactiveStatus
        : isVerified
          ? styles.activeStatus
          : `${styles.activeStatus} ${styles.pendingStatus}`;

    const statusText = isInactive
        ? "Your store is inactive"
        : isVerified
          ? "Your store is live"
          : "Not open to buyers yet";

    return (
        <div className={styles.container}>
            {showWelcomePopup ? (
                <div className={styles.popupOverlay}>
                    <div className={styles.popup}>
                        <button className={styles.popupClose} onClick={() => setShowWelcomePopup(false)} aria-label="Close">
                            ✕
                        </button>
                        <h2 className={styles.popupTitle}>Welcome to MoonStore, {seller?.businessName}!</h2>
                        <p className={styles.popupText}>Your account is ready. Here is how to get your store open to buyers:</p>
                        <ol className={styles.popupSteps}>
                            <li>Install the MoonStore app on your phone and turn on notifications, so you hear the moment a buyer pays.</li>
                            <li>Open Settings and finish your store: logo, tagline, banner and delivery locations.</li>
                            <li>Add at least 5 products with clear photos, clean titles and the right price. You can create categories as you add them.</li>
                            <li>Verify your identity and bank account from this page. Your store opens to buyers right after.</li>
                            <li>Share your store link in your social media bio, and paste the product link whenever you post a product.</li>
                        </ol>
                        <button className={styles.popupBtn} onClick={handleGoToSettings}>
                            Go to Settings
                        </button>
                    </div>
                </div>
            ) : null}

            {showVerify ? (
                <VerifyModal
                    identityDone={setup ? setup.identityDone : false}
                    attemptsLeft={setup ? setup.attemptsLeft : undefined}
                    onClose={() => setShowVerify(false)}
                    onDone={handleVerifyDone}
                />
            ) : null}

            <div className={styles.header}>
                <div>
                    <h2 className={styles.welcomeTitle}>Hi, {seller?.businessName || "Seller"}</h2>
                    <p className={statusClass}>{statusText}</p>
                </div>

                <button className={styles.visitBtn} onClick={handleVisitStore} disabled={isInactive}>
                    {isVerified ? "Visit store" : "Preview store"}
                </button>
            </div>

            <PushPrompt role="seller" />

            {isInactive ? (
                <p className={styles.inactiveBar}>Your store is inactive. Please contact support to fix it.</p>
            ) : null}

            {!isVerified ? (
                <div className={styles.card}>
                    <p className={styles.cardTitle}>Open your store to buyers</p>
                    <p className={styles.cardText}>
                        Buyers can't see your store yet. Finish these steps and it opens right away.
                    </p>

                    <ol className={styles.setupSteps}>
                        <li className={styles.setupStep}>
                            <span className={`${styles.stepMark} ${styles.stepMarkDone}`}>✓</span>
                            <div className={styles.stepBody}>
                                <p className={styles.stepTitle}>Create your account</p>
                            </div>
                        </li>

                        {showInstall ? (
                            <li className={styles.setupStep}>
                                <span
                                    className={
                                        installState === "installed" ? `${styles.stepMark} ${styles.stepMarkDone}` : styles.stepMark
                                    }
                                >
                                    {installState === "installed" ? "✓" : "2"}
                                </span>
                                <div className={styles.stepBody}>
                                    <p className={styles.stepTitle}>Install the MoonStore app</p>

                                    {installState === "prompt" ? (
                                        <>
                                            <p className={styles.cardText}>
                                                Hear the moment a buyer pays, straight on your phone.
                                            </p>
                                            <button className={styles.stepBtn} onClick={handleInstall}>
                                                Install app
                                            </button>
                                        </>
                                    ) : installState === "iphone" ? (
                                        <p className={styles.cardText}>
                                            Tap the Share button in Safari, choose Add to Home Screen, then open MoonStore from your
                                            Home Screen and log in again. iPhone only allows notifications from there.
                                        </p>
                                    ) : (
                                        <p className={styles.cardText}>Installed. Open MoonStore from your home screen.</p>
                                    )}
                                </div>
                            </li>
                        ) : null}

                        <li className={styles.setupStep}>
                            <span className={enoughProducts ? `${styles.stepMark} ${styles.stepMarkDone}` : styles.stepMark}>
                                {enoughProducts ? "✓" : productStepNo}
                            </span>
                            <div className={styles.stepBody}>
                                <p className={styles.stepTitle}>
                                    Add {minProducts} products ({Math.min(productCount, minProducts)}/{minProducts})
                                </p>
                                <progress
                                    className={styles.progress}
                                    value={Math.min(productCount, minProducts)}
                                    max={minProducts}
                                />
                                {enoughProducts ? null : (
                                    <button
                                        className={styles.stepBtn}
                                        onClick={() => navigate("/dashboard/products")}
                                    >
                                        Add products
                                    </button>
                                )}
                            </div>
                        </li>

                        <li className={styles.setupStep}>
                            <span className={styles.stepMark}>{productStepNo + 1}</span>
                            <div className={styles.stepBody}>
                                <p className={styles.stepTitle}>Verify your identity and bank</p>
                                <button
                                    className={styles.stepBtn}
                                    onClick={() => setShowVerify(true)}
                                    disabled={!enoughProducts}
                                >
                                    {setup && setup.identityDone ? "Finish bank setup" : "Verify account"}
                                </button>
                            </div>
                        </li>
                    </ol>

                    <a className={styles.helpLink} href={HELP_LINK} target="_blank" rel="noopener noreferrer">
                        Stuck? Chat with us on WhatsApp
                    </a>
                </div>
            ) : null}

            {isVerified ? (
                <>
                    {overview && overview.toShip > 0 ? (
                        <div className={styles.shipBanner}>
                            <div className={styles.shipInfo}>
                                <p className={styles.shipTitle}>
                                    {overview.toShip} {overview.toShip === 1 ? "order" : "orders"} to ship
                                </p>
                                <p className={styles.shipText}>
                                    Buyers are refunded automatically if an order is not shipped in time.
                                </p>
                            </div>
                            <button className={styles.shipBtn} onClick={() => navigate("/dashboard/inbox")}>
                                Open orders
                            </button>
                        </div>
                    ) : overview ? (
                        <div className={styles.shipQuiet}>
                            <p className={styles.shipQuietText}>No orders to ship right now.</p>
                            <button className={styles.shipQuietBtn} onClick={() => navigate("/dashboard/inbox")}>
                                Open orders
                            </button>
                        </div>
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

                    <div className={styles.columns}>
                        <div className={styles.colMain}>
                            <DashboardStats overview={ready} periodPhrase={periodPhrase} />
                            <SalesChart overview={ready} />
                        </div>

                        <div className={styles.colSide}>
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

                            <WeeklyEmailToggle on={overview ? overview.weeklyEmailOn : false} />
                        </div>
                    </div>
                </>
            ) : null}
        </div>
    );
};

export default DashboardPage;