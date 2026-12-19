import { useState } from "react";
import { requestBuyerLoginCode, verifyBuyerLoginCode } from "../api/api";
import { getOrCreateSessionId, saveBuyerEmailLocally } from "../utils/session";
import styles from "./BuyerLogin.module.css";

// the buyer proves the email is theirs with a 6 digit code, typed right inside the app.
// (An emailed link would open in the phone's browser, not in the installed app.)
const BuyerLogin = ({ onDone }) => {
    const [step, setStep] = useState("email");
    const [email, setEmail] = useState("");
    const [code, setCode] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    const handleSend = async (event) => {
        event.preventDefault();

        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail.includes("@")) {
            setError("Enter the email you used for your order.");
            return;
        }

        setBusy(true);
        setError("");
        setMessage("");

        const result = await requestBuyerLoginCode(cleanEmail);

        setBusy(false);

        if (result.error) {
            setError(result.error);
            return;
        }

        setEmail(cleanEmail);
        setStep("code");
        setMessage("If we have orders for that email, a 6 digit code is on its way. It can take a minute.");
    };

    const handleVerify = async (event) => {
        event.preventDefault();

        if (!/^\d{6}$/.test(code)) {
            setError("Enter the 6 digit code.");
            return;
        }

        setBusy(true);
        setError("");

        const result = await verifyBuyerLoginCode(email, code, getOrCreateSessionId());

        setBusy(false);

        if (result.error) {
            setError(result.error);
            return;
        }

        saveBuyerEmailLocally(result.email);
        localStorage.setItem("moonstore_session_ids", JSON.stringify(result.sessionIds));
        onDone();
    };

    const handleBack = () => {
        setStep("email");
        setCode("");
        setError("");
        setMessage("");
    };

    return (
        <div className={styles.card}>
            <h2 className={styles.title}>See your orders</h2>

            {step === "email" ? (
                <form className={styles.form} onSubmit={handleSend}>
                    <p className={styles.text}>Enter the email you used for your order. We will send you a 6 digit code.</p>
                    <input
                        className={styles.input}
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        maxLength={120}
                    />
                    <button className={styles.btn} type="submit" disabled={busy}>
                        {busy ? "Sending..." : "Send code"}
                    </button>
                </form>
            ) : (
                <form className={styles.form} onSubmit={handleVerify}>
                    <p className={styles.text}>{message}</p>
                    <input
                        className={styles.input}
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        placeholder="123456"
                        value={code}
                        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                        maxLength={6}
                    />
                    <button className={styles.btn} type="submit" disabled={busy}>
                        {busy ? "Checking..." : "Open my orders"}
                    </button>
                    <button className={styles.linkBtn} type="button" onClick={handleBack}>
                        Use a different email or send a new code
                    </button>
                </form>
            )}

            {error ? <p className={styles.error}>{error}</p> : null}
        </div>
    );
};

export default BuyerLogin;