import { useState, useEffect } from "react";
import { getReportedConversationsAdmin, getAdminToken, BASE_URL } from "../api/api";
import styles from "./AdminReportsPage.module.css";

const EXPORT_TIMEOUT_MS = 60000; // building a long chat PDF can take a while

const formatDate = (value) => {
    if (!value) return "—";

    return new Date(value).toLocaleDateString("en-NG", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
};

const AdminReportsPage = () => {
    const [reports, setReports] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);
    const [exportingId, setExportingId] = useState(null);
    const [notice, setNotice] = useState(null); // { title, text }

    useEffect(() => {
        let cancelled = false;

        const loadReports = async () => {
            setLoading(true);
            setError("");
            const data = await getReportedConversationsAdmin();

            if (cancelled) return;

            if (data.error) {
                setError(data.error);
            } else {
                setReports(data.reports || []);
            }

            setLoading(false);
        };

        loadReports();

        return () => {
            cancelled = true;
        };
    }, [attempt]);

    // asks the server for the PDF with the admin key, then saves it through the browser
    const handleExportPdf = async (conversationId) => {
        setExportingId(conversationId);

        try {
            const res = await fetch(`${BASE_URL}/admin/reports/${conversationId}/export`, {
                headers: { "admin-key": getAdminToken() || "" },
                signal: AbortSignal.timeout(EXPORT_TIMEOUT_MS),
            });

            if (!res.ok) {
                let text = "The PDF could not be made. Please try again.";

                try {
                    const json = await res.json();
                    if (json.message) text = json.message;
                } catch (parseError) {
                    // the answer was not JSON, so the default text stays
                }

                setNotice({ title: "Export failed", text });
                return;
            }

            const blob = await res.blob();
            const downloadUrl = window.URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = downloadUrl;
            link.download = `conversation-${conversationId}.pdf`;
            link.click();
            window.URL.revokeObjectURL(downloadUrl);
        } catch (err) {
            setNotice({
                title: "Export failed",
                text: "The PDF took too long or the connection dropped. Please try again.",
            });
        } finally {
            setExportingId(null);
        }
    };

    return (
        <div className={styles.page}>
            <div className={styles.header}>
                <div>
                    <h1 className={styles.title}>Reported orders</h1>
                    <p className={styles.subtitle}>
                        {reports.length === 0 ? "Conversations that buyers or sellers reported" : `${reports.length} reported`}
                    </p>
                </div>

                <button className={styles.ghostBtn} onClick={() => setAttempt((n) => n + 1)}>
                    Refresh
                </button>
            </div>

            {error ? (
                <div className={styles.errorBox}>
                    <p className={styles.errorText}>{error}</p>
                    <button className={styles.ghostBtn} onClick={() => setAttempt((n) => n + 1)}>
                        Try again
                    </button>
                </div>
            ) : null}

            {loading && !error ? <p className={styles.stateText}>Loading reports...</p> : null}

            {!loading && !error && reports.length === 0 ? (
                <div className={styles.emptyBox}>
                    <p className={styles.emptyTitle}>No reported conversations</p>
                    <p className={styles.stateText}>Nothing needs your attention here.</p>
                </div>
            ) : null}

            <div className={styles.list}>
                {reports.map((report) => (
                    <div key={report._id} className={styles.card}>
                        <div className={styles.cardHeader}>
                            <p className={styles.sellerName}>{report.sellerId?.businessName || "Unknown seller"}</p>
                            <span className={report.sellerId?.isActive ? styles.activeBadge : styles.inactiveBadge}>
                                {report.sellerId?.isActive ? "Active" : "Inactive"}
                            </span>
                        </div>

                        <p className={styles.sellerMeta}>
                            /{report.sellerId?.slug} · {report.sellerId?.email} · {report.sellerId?.whatsappNumber}
                        </p>

                        <p className={styles.reason}>{report.reportReason || "No reason given"}</p>

                        <div className={styles.footer}>
                            <div className={styles.buyerBox}>
                                <p className={styles.buyerMeta}>
                                    {report.buyerName || "—"} · {report.buyerEmail || "no email"} · {report.buyerPhone || "no phone"}
                                </p>
                                <p className={styles.date}>Reported around {formatDate(report.updatedAt)}</p>
                            </div>
                            <p className={styles.amount}>₦{(report.amount || 0).toLocaleString("en-NG")}</p>
                        </div>

                        <button
                            className={styles.exportBtn}
                            onClick={() => handleExportPdf(report._id)}
                            disabled={exportingId === report._id}
                        >
                            {exportingId === report._id ? "Making PDF..." : "Export chat as PDF"}
                        </button>
                    </div>
                ))}
            </div>

            {notice ? (
                <div className={styles.overlay}>
                    <div className={styles.dialog} role="dialog" aria-modal="true">
                        <h3 className={styles.dialogTitle}>{notice.title}</h3>
                        <p className={styles.dialogText}>{notice.text}</p>
                        <div className={styles.dialogActions}>
                            <button className={styles.confirmBtn} onClick={() => setNotice(null)}>
                                OK
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
};

export default AdminReportsPage;