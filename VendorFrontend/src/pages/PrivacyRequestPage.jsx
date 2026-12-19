import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { submitPrivacyRequest } from "../api/api";
import styles from "./PrivacyRequestPage.module.css";

const TYPES = [
    { value: "access", label: "Show me the data you hold about me" },
    { value: "correct", label: "Correct my data" },
    { value: "delete", label: "Delete my data" },
    { value: "stop_marketing", label: "Stop messages to me" },
    { value: "other", label: "Something else" },
];

const PrivacyRequestPage = () => {
    const navigate = useNavigate();
    const [form, setForm] = useState({ email: "", role: "buyer", type: "access", message: "", website: "" });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [sent, setSent] = useState(false);

    const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!form.email.trim()) {
            setError("Enter the email you used on MoonStore.");
            return;
        }

        setLoading(true);
        const result = await submitPrivacyRequest({ ...form, email: form.email.trim() });
        setLoading(false);

        if (result.error) {
            setError(result.error);
            return;
        }

        setSent(true);
    };

    return (
        <div className={styles.container}>

            <div className={styles.card}>
                <h1 className={styles.title}>Your data on MoonStore</h1>

                {sent ? (
                    <>
                        <p className={styles.text}>
                            We received your request. We will reply to the email address you gave us. Check your spam folder if you do
                            not see it.
                        </p>
                        <Link className={styles.link} to="/">
                            Back to MoonStore
                        </Link>
                    </>
                ) : (
                    <form className={styles.form} onSubmit={handleSubmit}>
                        <p className={styles.text}>
                            Ask what we hold about you, who received it, or have it corrected or removed. Use the email you used on
                            MoonStore, because we reply there.
                        </p>

                        <label className={styles.label} htmlFor="email">
                            Your email
                        </label>
                        <input
                            id="email"
                            className={styles.input}
                            type="email"
                            name="email"
                            autoComplete="email"
                            value={form.email}
                            onChange={handleChange}
                            maxLength={120}
                        />

                        <label className={styles.label} htmlFor="role">
                            You are a
                        </label>
                        <select id="role" className={styles.input} name="role" value={form.role} onChange={handleChange}>
                            <option value="buyer">Buyer</option>
                            <option value="seller">Seller</option>
                            <option value="other">Other</option>
                        </select>

                        <label className={styles.label} htmlFor="type">
                            What do you need?
                        </label>
                        <select id="type" className={styles.input} name="type" value={form.type} onChange={handleChange}>
                            {TYPES.map((item) => (
                                <option key={item.value} value={item.value}>
                                    {item.label}
                                </option>
                            ))}
                        </select>

                        <label className={styles.label} htmlFor="message">
                            Anything else we should know (optional)
                        </label>
                        <textarea
                            id="message"
                            className={styles.textarea}
                            name="message"
                            rows={4}
                            maxLength={1000}
                            value={form.message}
                            onChange={handleChange}
                        />

                        <input
                            className={styles.trap}
                            type="text"
                            name="website"
                            tabIndex={-1}
                            autoComplete="off"
                            aria-hidden="true"
                            value={form.website}
                            onChange={handleChange}
                        />

                        {error ? <p className={styles.error}>{error}</p> : null}

                        <button className={styles.btn} type="submit" disabled={loading}>
                            {loading ? "Sending..." : "Send request"}
                        </button>

                        <Link className={styles.link} to="/privacypolicy">
                            Read our Privacy Policy
                        </Link>
                    </form>
                )}
            </div>
        </div>
    );
};

export default PrivacyRequestPage;