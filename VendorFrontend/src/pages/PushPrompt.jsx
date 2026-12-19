import { useState, useEffect } from "react";
import { saveSellerPush, saveBuyerPush } from "../api/api";
import { getPushStatus, enablePush } from "../utils/push";
import styles from "./PushPrompt.module.css";

const TEXT = {
    seller: {
        title: "Turn on notifications",
        body: "Required. This is how you hear the moment a buyer pays. You have 48 hours to ship, or the buyer is refunded.",
    },
    buyer: {
        title: "Turn on notifications",
        body: "Required. This tells you when your order is shipped and when you must act, so you never miss your window to raise a problem.",
    },
};

// one card for sellers and buyers. role is "seller" or "buyer".
// Buyers also pass orders: a list of { conversationId, sessionId } for the orders to follow.
// It shows nothing once notifications are on
const PushPrompt = ({ role, orders }) => {
    const orderList = Array.isArray(orders) ? orders : [];
    const ordersKey = orderList.map((order) => order.conversationId).join(",");

    const [status, setStatus] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const save = (subscription) =>
        role === "seller" ? saveSellerPush(subscription) : saveBuyerPush(orderList, subscription);

    useEffect(() => {
        const current = getPushStatus();
        setStatus(current);

        if (current !== "granted") return;

        // a buyer with no orders has nothing to follow yet
        if (role === "buyer" && !ordersKey) return;

        // already allowed: quietly save this phone again, so it follows the logged-in seller and new orders.
        // A buyer does it once per visit for the same orders
        if (role === "buyer") {
            const flag = `push-synced-${ordersKey}`;
            try {
                if (window.sessionStorage.getItem(flag)) return;
                window.sessionStorage.setItem(flag, "1");
            } catch (err) {
                // storage may be blocked: carry on anyway
            }
        }

        enablePush(save);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [role, ordersKey]);

    const handleTurnOn = async () => {
        setBusy(true);
        setError("");

        const result = await enablePush(save);

        setBusy(false);
        setStatus(getPushStatus());

        if (result.error) setError(result.error);
    };

    if (!status || status === "granted") return null;
    if (role === "buyer" && !ordersKey) return null;

    const words = TEXT[role] || TEXT.seller;

    if (status === "ask") {
        return (
            <div className={styles.card}>
                <p className={styles.title}>{words.title}</p>
                <p className={styles.text}>{words.body}</p>
                <button className={styles.btn} onClick={handleTurnOn} disabled={busy}>
                    {busy ? "Turning on..." : "Turn on notifications"}
                </button>
                {error ? <p className={styles.error}>{error}</p> : null}
            </div>
        );
    }

    if (status === "denied") {
        return (
            <div className={styles.card}>
                <p className={styles.title}>Notifications are blocked</p>
                <p className={styles.text}>
                    Tap the lock or settings icon next to the address bar, set Notifications to Allow, then reload this page.
                </p>
            </div>
        );
    }

    if (status === "ios_install" && role === "seller") {
        return (
            <div className={styles.card}>
                <p className={styles.title}>Add MoonStore to your Home Screen</p>
                <p className={styles.text}>
                    iPhone only allows notifications from the Home Screen. Tap the Share button in Safari, choose Add to Home
                    Screen, then open MoonStore from your Home Screen and turn on notifications.
                </p>
            </div>
        );
    }

    return (
        <div className={styles.quiet}>
            <p className={styles.quietText}>
                This phone or browser cannot show MoonStore notifications. We will email you every update instead.
            </p>
        </div>
    );
};

export default PushPrompt;