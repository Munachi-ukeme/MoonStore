

import { useState } from "react";
import { saveBuyerEmail } from "../api/api";
import { saveBuyerEmailLocally, markPopupDismissed, getOrCreateSessionId } from "../utils/session";
import styles from "./EmailCapturePopup.module.css";

const EmailCapturePopup = ({ show, onClose, sellerId }) => {
    const [email, setEmail] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!email.trim()) {
            setError("Please enter your email");
            return;
        }

        setLoading(true);
        const sessionId = getOrCreateSessionId();
        const result = await saveBuyerEmail(email.trim(), sessionId, sellerId);
        setLoading(false);

        if (result.error) {
            setError(result.error);
            return;
        }

        // saved on this device so the popup does not show again
        saveBuyerEmailLocally(email.trim());
        setSuccess(true);

        setTimeout(() => {
            onClose();
        }, 1500);
    };

    const handleDismiss = () => {
        // sessionStorage: it comes back the next time the tab is opened
        markPopupDismissed();
        onClose();
    };

    if (!show) return null;

    return (
        // clicking the dark area closes it. Clicks inside the card are stopped so they do not
        <div className={styles.overlay} onClick={handleDismiss}>
            <div className={styles.card} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                <button className={styles.closeBtn} onClick={handleDismiss} aria-label="Close">
                    ✕
                </button>

                {success ? (
                    <div className={styles.successState}>
                        <p className={styles.successIcon}>✓</p>
                        <p className={styles.successText}>Email saved. You can now track your orders from any device.</p>
                    </div>
                ) : (
                    <form className={styles.form} onSubmit={handleSubmit}>
                        <p className={styles.title}>Keep track of your orders</p>
                        <p className={styles.text}>
                            Enter your email to see your chat history and get told when the seller replies.
                        </p>

                        <input
                            className={styles.input}
                            type="email"
                            placeholder="you@email.com"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />

                        <p className={styles.notice}>
                            We use your email only for your orders and order updates, never for marketing. Read our{" "}
                            <a href="/privacypolicy" target="_blank" rel="noopener noreferrer">
                                Privacy Policy
                            </a>
                            .
                        </p>

                        {error ? <p className={styles.error}>{error}</p> : null}

                        <button type="submit" className={styles.submitBtn} disabled={loading}>
                            {loading ? "Saving..." : "Save my email"}
                        </button>
                        <button type="button" className={styles.skipBtn} onClick={handleDismiss}>
                            Skip for now
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
};

export default EmailCapturePopup;