import { useState, useEffect } from "react";
import { getBanks, verifyAccount, startVerification } from "../api/api";
import styles from "./VerifyModal.module.css";

const HELP_LINK = "https://wa.me/2349126664419?text=Hi%20MoonStore%2C%20I%20need%20help%20verifying%20my%20account";

const VerifyModal = ({ identityDone, attemptsLeft, onClose, onDone }) => {
    const [banks, setBanks] = useState([]);
    const [banksLoading, setBanksLoading] = useState(true);
    const [resolving, setResolving] = useState(false);
    const [resolvedName, setResolvedName] = useState("");
    const [bankError, setBankError] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState("");
    const [consent, setConsent] = useState(false);

    const [form, setForm] = useState({
        identifier: "",
        dateOfBirth: "",
        bankCode: "",
        bankName: "",
        accountNumber: "",
    });

    useEffect(() => {
        const loadBanks = async () => {
            const result = await getBanks();
            if (!result.error && result.banks) {
                const unique = result.banks.filter(
                    (bank, index, list) => list.findIndex((item) => item.code === bank.code) === index
                );
                setBanks(unique);
            }
            setBanksLoading(false);
        };
        loadBanks();
    }, []);

    // finds the account name once the bank and the 10 digits are filled in
    useEffect(() => {
        let cancelled = false;

        if (form.accountNumber.length !== 10 || !form.bankCode) {
            setResolvedName("");
            setBankError("");
            return;
        }

        const resolve = async () => {
            setResolving(true);
            setBankError("");
            setResolvedName("");
            const result = await verifyAccount(form.accountNumber, form.bankCode);
            if (cancelled) return;

            if (result.error) {
                setBankError("Account not found. Check the number and the bank.");
            } else {
                setResolvedName(result.accountName);
            }
            setResolving(false);
        };

        resolve();

        return () => {
            cancelled = true;
        };
    }, [form.accountNumber, form.bankCode]);

    const handleChange = (e) => {
        let { name, value } = e.target;
        if (name === "identifier") value = value.replace(/\D/g, "").slice(0, 11);
        if (name === "accountNumber") value = value.replace(/\D/g, "").slice(0, 10);
        setForm((prev) => ({ ...prev, [name]: value }));
    };

    const handleBankChange = (e) => {
        const selected = banks.find((bank) => bank.code === e.target.value);
        setForm((prev) => ({
            ...prev,
            bankCode: selected ? selected.code : "",
            bankName: selected ? selected.name : "",
        }));
    };

    const validate = () => {
        if (!identityDone) {
            if (!/^\d{11}$/.test(form.identifier)) return "Enter your 11-digit NIN";
            if (!form.dateOfBirth) return "Enter your date of birth";
            if (new Date(form.dateOfBirth) > new Date()) return "Enter a valid date of birth";
            if (!consent) return "Please agree to identity verification to continue";
        }
        if (!form.bankCode) return "Please select your bank";
        if (form.accountNumber.length !== 10) return "Enter a valid 10-digit account number";
        if (!resolvedName) return "Account name could not be found. Check your details.";
        return "";
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        const problem = validate();
        if (problem) {
            setError(problem);
            return;
        }

        setLoading(true);
        const result = await startVerification({
            identifier: form.identifier,
            dateOfBirth: form.dateOfBirth,
            consent: true,
            bankDetails: {
                accountNumber: form.accountNumber,
                bankCode: form.bankCode,
                bankName: form.bankName,
            },
        });
        setLoading(false);

        if (result.error) {
            setError(result.error);
            return;
        }

        onDone(result.seller, result.verified === true);

        if (result.verified) {
            setSuccess(result.message);
        } else {
            setError(result.message);
        }
    };

    if (success) {
        return (
            <div className={styles.overlay}>
                <div className={styles.sheet}>
                    <h2 className={styles.title}>You're verified</h2>
                    <p className={styles.text}>{success}</p>
                    <button className={styles.primaryBtn} onClick={onClose}>
                        Done
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.overlay}>
            <div className={styles.sheet}>
                <button className={styles.closeBtn} onClick={onClose} aria-label="Close">
                    ✕
                </button>

                <h2 className={styles.title}>Verify your account</h2>
                <p className={styles.text}>
                    Buyers' payments are held safely until delivery by Rubies Microfinance Bank (licensed by the
                    Central Bank of Nigeria), through our partner EscrowPay. EscrowPay checks every seller once before
                    they can receive payments.
                </p>

                <form className={styles.form} onSubmit={handleSubmit} noValidate>
                    {identityDone ? (
                        <p className={styles.okBox}>
                            Your identity is already verified. Only your bank account is left.
                        </p>
                    ) : (
                        <>
                            <p className={styles.infoBox}>
                                Enter your NIN and date of birth exactly as they appear on your NIN record. Your NIN is
                                sent securely to EscrowPay and is never stored by MoonStore.
                            </p>

                            <div className={styles.field}>
                                <label className={styles.label} htmlFor="identifier">NIN</label>
                                <input
                                    id="identifier"
                                    className={styles.input}
                                    type="text"
                                    inputMode="numeric"
                                    name="identifier"
                                    placeholder="11-digit NIN"
                                    autoComplete="off"
                                    value={form.identifier}
                                    onChange={handleChange}
                                />
                            </div>

                            <div className={styles.field}>
                                <label className={styles.label} htmlFor="dateOfBirth">Date of birth</label>
                                <input
                                    id="dateOfBirth"
                                    className={styles.input}
                                    type="date"
                                    name="dateOfBirth"
                                    max={new Date().toISOString().split("T")[0]}
                                    value={form.dateOfBirth}
                                    onChange={handleChange}
                                />
                            </div>

                            <label className={styles.consentRow}>
                                <input
                                    type="checkbox"
                                    checked={consent}
                                    onChange={(e) => setConsent(e.target.checked)}
                                />
                                <span>
                                    I agree that EscrowPay, a third party, verifies my identity, and that payments are
                                    held by a licensed bank.
                                </span>
                            </label>
                        </>
                    )}

                    <p className={styles.warnBox}>
                        Use a bank account in your own name, exactly as it appears on your NIN. This is where your sales
                        money is sent, and MoonStore cannot recover money sent to a wrong account. Business or someone
                        else's accounts will be rejected.
                    </p>

                    <div className={styles.field}>
                        <label className={styles.label} htmlFor="bankCode">Bank</label>
                        {banksLoading ? (
                            <p className={styles.hint}>Loading banks...</p>
                        ) : (
                            <select
                                id="bankCode"
                                className={styles.input}
                                value={form.bankCode}
                                onChange={handleBankChange}
                            >
                                <option value="">Select your bank</option>
                                {banks.map((bank) => (
                                    <option key={bank.code} value={bank.code}>
                                        {bank.name}
                                    </option>
                                ))}
                            </select>
                        )}
                    </div>

                    <div className={styles.field}>
                        <label className={styles.label} htmlFor="accountNumber">Account number</label>
                        <input
                            id="accountNumber"
                            className={styles.input}
                            type="text"
                            inputMode="numeric"
                            name="accountNumber"
                            placeholder="10-digit account number"
                            autoComplete="off"
                            value={form.accountNumber}
                            onChange={handleChange}
                        />
                        {resolving ? <p className={styles.hint}>Checking account...</p> : null}
                        {resolvedName && !resolving ? <p className={styles.resolved}>✓ {resolvedName}</p> : null}
                        {bankError && !resolving ? <p className={styles.error}>{bankError}</p> : null}
                    </div>

                    {error ? <p className={styles.error}>{error}</p> : null}

                    {!identityDone && typeof attemptsLeft === "number" ? (
                        <p className={styles.hint}>
                            {attemptsLeft} {attemptsLeft === 1 ? "try" : "tries"} left today for the NIN check.
                        </p>
                    ) : null}

                    <button className={styles.primaryBtn} type="submit" disabled={loading}>
                        {loading ? "Verifying..." : "Verify and open my store"}
                    </button>
                </form>

                <a className={styles.helpLink} href={HELP_LINK} target="_blank" rel="noopener noreferrer">
                    Stuck? Chat with us on WhatsApp
                </a>
            </div>
        </div>
    );
};

export default VerifyModal;