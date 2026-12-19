import { useState, useEffect } from "react";
import {
    getPrivacyRequestsAdmin,
    updatePrivacyRequestAdmin,
    exportPersonDataAdmin,
    anonymiseBuyerAdmin,
} from "../api/api";
import { downloadJson } from "../utils/downloadJson";
import styles from "./AdminPrivacyPage.module.css";

const TYPE_LABELS = {
    access: "Show my data",
    correct: "Correct my data",
    delete: "Delete my data",
    stop_marketing: "Stop messages",
    other: "Something else",
};

const STATUS_LABELS = { new: "New", in_progress: "In progress", done: "Done" };

const shortDate = (value) =>
    new Date(value).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });

// admin: privacy requests, export one person's data, remove a buyer's details
const AdminPrivacyPage = () => {
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notes, setNotes] = useState({});
    const [busyId, setBusyId] = useState("");

    const [email, setEmail] = useState("");
    const [type, setType] = useState("buyer");
    const [working, setWorking] = useState(false);
    const [message, setMessage] = useState("");
    const [confirmRemove, setConfirmRemove] = useState(false);

    const loadRequests = async () => {
        setLoading(true);
        setError("");

        const result = await getPrivacyRequestsAdmin();

        setLoading(false);

        if (result.error) {
            setError(result.error);
            return;
        }

        setRequests(result.requests);
    };

    useEffect(() => {
        loadRequests();
    }, []);

    const handleStatus = async (request, status) => {
        setBusyId(request._id);

        const note = notes[request._id] !== undefined ? notes[request._id] : request.note;
        const result = await updatePrivacyRequestAdmin(request._id, status, note);

        setBusyId("");

        if (result.error) {
            setError(result.error);
            return;
        }

        setRequests((list) => list.map((item) => (item._id === request._id ? result.request : item)));
    };

    const handleExport = async () => {
        setMessage("");

        if (!email.trim()) {
            setMessage("Enter an email first.");
            return;
        }

        setWorking(true);
        const result = await exportPersonDataAdmin(type, email.trim());
        setWorking(false);

        if (result.error) {
            setMessage(result.error);
            return;
        }

        downloadJson(result, `${type}-data.json`);
        setMessage("Downloaded. Send it to the person by email.");
    };

    const handleRemove = async () => {
        setWorking(true);
        const result = await anonymiseBuyerAdmin(email.trim());
        setWorking(false);
        setConfirmRemove(false);

        if (result.error) {
            setMessage(result.error);
            return;
        }

        setMessage(`Buyer details removed from ${result.orders} ${result.orders === 1 ? "order" : "orders"}.`);
    };

    return (
        <div className={styles.page}>
            <div className={styles.card}>
                <p className={styles.title}>Look up one person</p>
                <p className={styles.text}>Download everything we hold about a buyer or a seller. NIN numbers are never stored.</p>

                <input
                    className={styles.input}
                    type="email"
                    placeholder="Their email"
                    value={email}
                    onChange={(e) => {
                        setEmail(e.target.value);
                        setConfirmRemove(false);
                    }}
                />

                <select className={styles.input} value={type} onChange={(e) => setType(e.target.value)}>
                    <option value="buyer">Buyer</option>
                    <option value="seller">Seller</option>
                </select>

                <div className={styles.actions}>
                    <button className={styles.btn} onClick={handleExport} disabled={working}>
                        {working ? "Working..." : "Download their data"}
                    </button>

                    {type === "buyer" ? (
                        confirmRemove ? (
                            <button className={styles.dangerBtn} onClick={handleRemove} disabled={working}>
                                Yes, remove this buyer's details
                            </button>
                        ) : (
                            <button className={styles.ghostBtn} onClick={() => setConfirmRemove(true)} disabled={working || !email.trim()}>
                                Remove buyer details
                            </button>
                        )
                    ) : null}
                </div>

                {confirmRemove ? (
                    <p className={styles.text}>
                        This clears the buyer's name, email, phone and address from their orders and cannot be undone. Payment and
                        dispute records stay.
                    </p>
                ) : null}

                {message ? <p className={styles.message}>{message}</p> : null}
            </div>

            <div className={styles.card}>
                <p className={styles.title}>Privacy requests</p>

                {loading ? <p className={styles.text}>Loading...</p> : null}
                {error ? <p className={styles.error}>{error}</p> : null}
                {!loading && requests.length === 0 ? <p className={styles.text}>No requests yet.</p> : null}

                <div className={styles.list}>
                    {requests.map((request) => (
                        <div key={request._id} className={styles.row}>
                            <div className={styles.rowTop}>
                                <p className={styles.rowTitle}>{TYPE_LABELS[request.type]}</p>
                                <span className={`${styles.badge} ${request.status === "done" ? styles.badgeDone : ""}`}>
                                    {STATUS_LABELS[request.status]}
                                </span>
                            </div>
                            <p className={styles.meta}>
                                {request.email} · {request.role} · {shortDate(request.createdAt)}
                            </p>
                            {request.message ? <p className={styles.text}>{request.message}</p> : null}

                            <input
                                className={styles.input}
                                placeholder="Note, for example: data sent by email"
                                maxLength={500}
                                value={notes[request._id] !== undefined ? notes[request._id] : request.note}
                                onChange={(e) => setNotes((prev) => ({ ...prev, [request._id]: e.target.value }))}
                            />

                            <div className={styles.actions}>
                                {request.status !== "in_progress" ? (
                                    <button className={styles.ghostBtn} onClick={() => handleStatus(request, "in_progress")} disabled={busyId === request._id}>
                                        Mark in progress
                                    </button>
                                ) : null}
                                {request.status !== "done" ? (
                                    <button className={styles.btn} onClick={() => handleStatus(request, "done")} disabled={busyId === request._id}>
                                        Mark done
                                    </button>
                                ) : null}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default AdminPrivacyPage;