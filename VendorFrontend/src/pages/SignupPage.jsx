import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { requestSignupConfirmation, confirmSignup } from "../api/api";
import styles from "./SignupPage.module.css";

const HELP_LINK = "https://wa.me/2349126664419?text=Hi%20MoonStore%2C%20I%20need%20help%20with%20signup";
const RESEND_SECONDS = 60;

const HEARD_OPTIONS = [
    "Facebook",
    "Threads",
    "Google Search",
    "Referred by a friend",
    "Ads",
    "Instagram",
    "Other",
];

// 08012345678, +234 801 234 5678 and 2348012345678 all become 2348012345678
const normalizeWhatsapp = (raw) => {
    const digits = raw.replace(/\D/g, "");
    if (digits.length === 11 && digits.startsWith("0")) {
        return `234${digits.slice(1)}`;
    }
    return digits;
};

const SignupPage = () => {
    const navigate = useNavigate();
    const { login } = useAuth();
    const [searchParams] = useSearchParams();
    const tokenFromUrl = searchParams.get("token");
    const startedRef = useRef(false);

    const [confirming, setConfirming] = useState(!!tokenFromUrl);
    const [tokenError, setTokenError] = useState("");

    const [sent, setSent] = useState(false);
    const [cooldown, setCooldown] = useState(0);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const [form, setForm] = useState({
        businessName: "",
        email: "",
        password: "",
        whatsappNumber: "",
        howHeardAboutUs: "",
        howHeardAboutUsOther: "",
    });

    // the emailed link was opened: create the store account and go to the dashboard
    useEffect(() => {
        if (!tokenFromUrl || startedRef.current) return;
        startedRef.current = true;

        const confirm = async () => {
            const result = await confirmSignup(tokenFromUrl);

            if (result.error) {
                setTokenError(result.error);
                setConfirming(false);
                return;
            }

            login(result.token, result.seller);
            navigate("/dashboard", { state: { justSignedUp: true }, replace: true });
        };

        confirm();
    }, [tokenFromUrl, login, navigate]);

    // counts down the "send again" wait
    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
        return () => clearTimeout(timer);
    }, [cooldown]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const validate = () => {
        const name = form.businessName.trim();
        if (name.length < 2) return "Enter your business name";
        if (name.length > 60) return "Business name is too long (60 characters max)";
        if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) return "Enter a valid email address";
        if (form.password.length < 8) return "Password must be at least 8 characters";
        if (form.password.length > 72) return "Password is too long (72 characters max)";

        const whatsapp = normalizeWhatsapp(form.whatsappNumber);
        if (whatsapp.length !== 13) return "Enter a valid WhatsApp number, e.g. 08012345678";
        if (!whatsapp.startsWith("234")) return "MoonStore is currently only available to sellers in Nigeria.";

        if (!form.howHeardAboutUs) return "Please tell us how you heard about MoonStore";
        if (form.howHeardAboutUs === "Other" && !form.howHeardAboutUsOther.trim()) {
            return "Please tell us where you heard about MoonStore";
        }
        return "";
    };

    const sendEmail = async () => {
        setError("");
        const problem = validate();
        if (problem) {
            setError(problem);
            return;
        }

        setLoading(true);
        const result = await requestSignupConfirmation({
            businessName: form.businessName.trim(),
            email: form.email.trim(),
            password: form.password,
            whatsappNumber: normalizeWhatsapp(form.whatsappNumber),
            howHeardAboutUs: form.howHeardAboutUs,
            howHeardAboutUsOther: form.howHeardAboutUs === "Other" ? form.howHeardAboutUsOther.trim() : "",
        });
        setLoading(false);

        if (result.error) {
            setError(result.error);
            return;
        }

        setSent(true);
        setCooldown(RESEND_SECONDS);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        sendEmail();
    };

    const startAgain = () => {
        setTokenError("");
        navigate("/register");
    };

    const helpLink = (
        <a className={styles.helpLink} href={HELP_LINK} target="_blank" rel="noopener noreferrer">
            Stuck? Chat with us on WhatsApp
        </a>
    );

    if (confirming) {
        return (
            <div className={styles.page}>
                <div className={styles.card}>
                    <h1 className={styles.brand}>MoonStore</h1>
                    <p className={styles.message}>Confirming your email and opening your store...</p>
                    {helpLink}
                </div>
            </div>
        );
    }

    if (tokenError) {
        return (
            <div className={styles.page}>
                <div className={styles.card}>
                    <h1 className={styles.brand}>MoonStore</h1>
                    <p className={styles.error}>{tokenError}</p>
                    <button className={styles.primaryBtn} onClick={() => navigate("/login")}>
                        Log In
                    </button>
                    <button className={styles.secondaryBtn} onClick={startAgain}>
                        Start Signup Again
                    </button>
                    {helpLink}
                </div>
            </div>
        );
    }

    if (sent) {
        return (
            <div className={styles.page}>
                <div className={styles.card}>
                    <h1 className={styles.brand}>MoonStore</h1>
                    <h2 className={styles.title}>Check your email</h2>
                    <p className={styles.message}>
                        We sent a link to <strong>{form.email.trim()}</strong>. Click it to open your
                        store. The link works for 30 minutes. If you can't see it, check your spam folder.
                    </p>

                    {error ? <p className={styles.error}>{error}</p> : null}

                    <button
                        className={styles.secondaryBtn}
                        onClick={sendEmail}
                        disabled={loading || cooldown > 0}
                    >
                        {cooldown > 0 ? `Send again in ${cooldown}s` : loading ? "Sending..." : "Send the email again"}
                    </button>
                    <button className={styles.linkBtn} onClick={() => setSent(false)}>
                        Wrong email? Go back
                    </button>
                    {helpLink}
                </div>
            </div>
        );
    }

    return (
        <div className={styles.page}>
            <div className={styles.card}>
                <h1 className={styles.brand}>MoonStore</h1>
                <h2 className={styles.title}>Create your store</h2>
                <p className={styles.message}>
                    It's free to start. Set up your store and add your products first. You verify your
                    identity and bank account later, before your store opens to buyers.
                </p>

                <form className={styles.form} onSubmit={handleSubmit} noValidate>
                    <div className={styles.field}>
                        <label className={styles.label} htmlFor="businessName">Business name</label>
                        <input
                            id="businessName"
                            className={styles.input}
                            type="text"
                            name="businessName"
                            placeholder="e.g. Chinwe Fashion"
                            maxLength={60}
                            autoComplete="organization"
                            value={form.businessName}
                            onChange={handleChange}
                        />
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label} htmlFor="email">Email address</label>
                        <input
                            id="email"
                            className={styles.input}
                            type="email"
                            name="email"
                            placeholder="you@example.com"
                            maxLength={254}
                            autoComplete="email"
                            value={form.email}
                            onChange={handleChange}
                        />
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label} htmlFor="password">Password</label>
                        <div className={styles.passwordWrapper}>
                            <input
                                id="password"
                                className={styles.input}
                                type={showPassword ? "text" : "password"}
                                name="password"
                                placeholder="At least 8 characters"
                                maxLength={72}
                                autoComplete="new-password"
                                value={form.password}
                                onChange={handleChange}
                            />
                            <button
                                className={styles.eyeBtn}
                                onClick={() => setShowPassword((prev) => !prev)}
                                type="button"
                            >
                                {showPassword ? "Hide" : "Show"}
                            </button>
                        </div>
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label} htmlFor="whatsappNumber">WhatsApp number</label>
                        <input
                            id="whatsappNumber"
                            className={styles.input}
                            type="tel"
                            name="whatsappNumber"
                            placeholder="08012345678"
                            maxLength={17}
                            autoComplete="tel"
                            value={form.whatsappNumber}
                            onChange={handleChange}
                        />
                        <p className={styles.hint}>Buyers and our team will reach you on this number.</p>
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label} htmlFor="howHeardAboutUs">How did you hear about us?</label>
                        <select
                            id="howHeardAboutUs"
                            className={styles.input}
                            name="howHeardAboutUs"
                            value={form.howHeardAboutUs}
                            onChange={handleChange}
                        >
                            <option value="">Select an option</option>
                            {HEARD_OPTIONS.map((option) => (
                                <option key={option} value={option}>{option}</option>
                            ))}
                        </select>

                        {form.howHeardAboutUs === "Other" ? (
                            <input
                                className={`${styles.input} ${styles.otherInput}`}
                                type="text"
                                name="howHeardAboutUsOther"
                                placeholder="Please tell us where"
                                maxLength={100}
                                value={form.howHeardAboutUsOther}
                                onChange={handleChange}
                            />
                        ) : null}
                    </div>

                    {error ? <p className={styles.error}>{error}</p> : null}

                    <p className={styles.agreeText}>
                        By continuing you agree to our{" "}
                        <button className={styles.linkBtn} type="button" onClick={() => navigate("/termsofservice")}>
                            Terms of Service
                        </button>{" "}
                        and{" "}
                        <button className={styles.linkBtn} type="button" onClick={() => navigate("/privacypolicy")}>
                            Privacy Policy
                        </button>
                        .
                    </p>

                    <button className={styles.primaryBtn} type="submit" disabled={loading}>
                        {loading ? "Sending email..." : "Continue"}
                    </button>
                </form>

                <p className={styles.footerText}>
                    Already have an account?{" "}
                    <button className={styles.linkBtn} onClick={() => navigate("/login")}>Log in</button>
                </p>
                <p className={styles.footerText}>
                    I'm a buyer{" "}
                    <button className={styles.linkBtn} onClick={() => navigate("/")}>Login</button>
                </p>
                {helpLink}
            </div>
        </div>
    );
};

export default SignupPage;