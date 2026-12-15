import { useState, useEffect } from "react";
import { getExitSurveys } from "../api/api";
import { whatsappLink } from "../utils/whatsappLink";
import styles from "./AdminExitSurveysPage.module.css";

// the same labels as the backend list in utils/exitReasons.js
const REASON_LABELS = {
    no_sales: "Not enough sales",
    too_expensive: "Fees too high",
    too_complicated: "Too complicated",
    other_platform: "Found another platform",
    closing_business: "Closing business",
    other: "Something else",
};

const AdminExitSurveysPage = () => {
    const [surveys, setSurveys] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);
    const [search, setSearch] = useState("");

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoading(true);
            setError("");
            const result = await getExitSurveys();

            if (cancelled) return;

            if (result.error) {
                setError(result.error);
            } else {
                setSurveys(result.exitSurveys || []);
            }

            setLoading(false);
        };

        load();

        return () => {
            cancelled = true;
        };
    }, [attempt]);

    const term = search.trim().toLowerCase();

    const visible = surveys.filter((survey) => {
        if (!term) return true;

        const label = REASON_LABELS[survey.reasonCategory] || "";
        const text = `${survey.businessName} ${survey.email} ${survey.reason} ${label}`.toLowerCase();

        return text.includes(term);
    });

    return (
        <div className={styles.page}>
            <div className={styles.header}>
                <div>
                    <h1 className={styles.title}>Exit surveys</h1>
                    <p className={styles.subtitle}>Why sellers left. {surveys.length} so far</p>
                </div>

                <input
                    type="search"
                    className={styles.search}
                    placeholder="Search store, email or reason"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
            </div>

            {error ? (
                <div className={styles.errorBox}>
                    <p className={styles.errorText}>{error}</p>
                    <button className={styles.retryBtn} onClick={() => setAttempt((n) => n + 1)}>
                        Try again
                    </button>
                </div>
            ) : null}

            {loading && !error ? <p className={styles.state}>Loading exit surveys...</p> : null}

            {!loading && !error && visible.length === 0 ? (
                <p className={styles.state}>{surveys.length === 0 ? "No exit surveys yet." : "Nothing matches your search."}</p>
            ) : null}

            <div className={styles.list}>
                {visible.map((survey) => (
                    <div key={survey._id} className={styles.row}>
                        <div className={styles.store}>
                            <p className={styles.name}>{survey.businessName}</p>
                            <p className={styles.meta}>{survey.email}</p>
                            <p className={styles.meta}>moonstore.ng/{survey.slug}</p>
                        </div>

                        <div className={styles.reason}>
                            {REASON_LABELS[survey.reasonCategory] ? (
                                <span className={styles.tag}>{REASON_LABELS[survey.reasonCategory]}</span>
                            ) : null}
                            <p className={styles.note}>{survey.reason}</p>
                        </div>

                        <div className={styles.side}>
                            <p className={styles.meta}>{new Date(survey.createdAt).toLocaleDateString("en-NG")}</p>
                            {survey.whatsappNumber ? (
                                <a
                                    className={styles.link}
                                    href={whatsappLink(survey.whatsappNumber)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    WhatsApp
                                </a>
                            ) : null}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default AdminExitSurveysPage;