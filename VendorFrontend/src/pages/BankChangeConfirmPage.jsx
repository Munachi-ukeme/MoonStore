import { useState } from "react";
import { Link } from "react-router-dom";
import { confirmBankChange } from "../api/api";
import styles from "./BankChangeConfirmPage.module.css";

// opened from the email. A button is needed on purpose: email scanners open links by themselves
// and must not be able to confirm the change
const BankChangeConfirmPage = () => {
    // the token sits after the # in the link, so it never reaches a server
    const token = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("token") || "";

    const [status, setStatus] = useState("ready");
    const [message, setMessage] = useState("");

    const handleConfirm = async () => {
        setStatus("busy");

        const result = await confirmBankChange(token);

        if (result.error) {
            setMessage(result.error);
            setStatus("error");
            return;
        }

        setMessage(result.message);
        setStatus("done");
    };

    return (
        <div className={styles.container}>
            <div className={styles.card}>
                <h1 className={styles.title}>Confirm your payout account</h1>

                {!token ? (
                    <p className={styles.text}>This link is not valid. Start the change again from Settings.</p>
                ) : status === "done" ? (
                    <>
                        <p className={styles.success}>{message}</p>
                        <Link className={styles.link} to="/dashboard">
                            Go to my dashboard
                        </Link>
                    </>
                ) : status === "error" ? (
                    <>
                        <p className={styles.error}>{message}</p>
                        <Link className={styles.link} to="/dashboard">
                            Go to my dashboard
                        </Link>
                    </>
                ) : (
                    <>
                        <p className={styles.text}>
                            You asked to change the bank account that receives your sales payouts. Tap the button only if this was you.
                        </p>
                        <button className={styles.btn} onClick={handleConfirm} disabled={status === "busy"}>
                            {status === "busy" ? "Confirming..." : "Yes, change my payout account"}
                        </button>
                        <p className={styles.note}>
                            If this was not you, do not tap the button. Change your password and contact MoonStore support on WhatsApp:
                            09126664419.
                        </p>
                    </>
                )}
            </div>
        </div>
    );
};

export default BankChangeConfirmPage;