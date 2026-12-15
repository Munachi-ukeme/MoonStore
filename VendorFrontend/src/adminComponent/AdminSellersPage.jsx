import { useState, useEffect, useCallback } from "react";
import { getAllSellers, activateStore, deactivateStore, deleteSellerAdmin } from "../api/api";
import DateRangeFilter from "../adminComponent/DateRangeFilter";
import { whatsappLink } from "../utils/whatsappLink";
import styles from "./AdminSellersPage.module.css";

// a day runs from 00:00 to 23:59 Lagos time (UTC+1)
const startOfDay = (value) => new Date(`${value}T00:00:00.000+01:00`);
const endOfDay = (value) => new Date(`${value}T23:59:59.999+01:00`);

const formatDate = (value) => {
    if (!value) return "—";

    return new Date(value).toLocaleDateString("en-NG", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
};

const heardVia = (seller) => {
    if (seller.howHeardAboutUs === "Other" && seller.howHeardAboutUsOther) {
        return `Other: ${seller.howHeardAboutUsOther}`;
    }

    return seller.howHeardAboutUs || "—";
};

const AdminSellersPage = () => {
    const [sellers, setSellers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [actionLoading, setActionLoading] = useState(null); // the email of the row that is busy
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");
    const [dateRange, setDateRange] = useState({ start: "", end: "" });
    const [confirmAction, setConfirmAction] = useState(null); // { type: "deactivate" | "delete", seller }
    const [notice, setNotice] = useState(null); // { title, text }

    const loadSellers = useCallback(async () => {
        const data = await getAllSellers();

        if (data.error) {
            setError(data.error);
        } else {
            setError("");
            setSellers(data.sellers || []);
        }

        setLoading(false);
    }, []);

    useEffect(() => {
        loadSellers();
    }, [loadSellers]);

    // runs one action for one seller, tells the admin if it failed, then refreshes the list quietly
    const runAction = async (email, action, failTitle) => {
        setActionLoading(email);
        const result = await action(email);
        setActionLoading(null);

        if (result && result.error) {
            setNotice({ title: failTitle, text: result.error });
            return;
        }

        await loadSellers();
    };

    const handleActivate = (seller) => runAction(seller.email, activateStore, "Not activated");

    const handleConfirm = async () => {
        if (!confirmAction) return;

        const { type, seller } = confirmAction;
        setConfirmAction(null);

        if (type === "deactivate") {
            await runAction(seller.email, deactivateStore, "Not deactivated");
        } else {
            await runAction(seller.email, deleteSellerAdmin, "Not deleted");
        }
    };

    const term = searchTerm.trim().toLowerCase();
    const activeCount = sellers.filter((seller) => seller.isActive).length;

    const filteredSellers = sellers.filter((seller) => {
        const matchesSearch =
            !term ||
            (seller.businessName || "").toLowerCase().includes(term) ||
            (seller.email || "").toLowerCase().includes(term);

        const matchesStatus =
            statusFilter === "all" ||
            (statusFilter === "active" && seller.isActive) ||
            (statusFilter === "inactive" && !seller.isActive);

        const joined = new Date(seller.joinedDate);
        const matchesStart = !dateRange.start || joined >= startOfDay(dateRange.start);
        const matchesEnd = !dateRange.end || joined <= endOfDay(dateRange.end);

        return matchesSearch && matchesStatus && matchesStart && matchesEnd;
    });

    if (loading) return <p className={styles.stateText}>Loading sellers...</p>;

    return (
        <div className={styles.page}>
            <div className={styles.header}>
                <h1 className={styles.title}>Sellers</h1>
                <p className={styles.subtitle}>
                    {sellers.length} in total · {activeCount} active · {sellers.length - activeCount} inactive
                </p>
            </div>

            <div className={styles.filterRow}>
                <input
                    type="search"
                    className={styles.searchInput}
                    placeholder="Search by business name or email"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                />

                <select className={styles.statusSelect} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                    <option value="all">All</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                </select>

                <DateRangeFilter onChange={(start, end) => setDateRange({ start, end })} />
            </div>

            {error ? (
                <div className={styles.errorBox}>
                    <p className={styles.errorText}>{error}</p>
                    <button className={styles.ghostBtn} onClick={loadSellers}>
                        Try again
                    </button>
                </div>
            ) : null}

            {!error && filteredSellers.length === 0 ? <p className={styles.stateText}>No sellers match.</p> : null}

            {filteredSellers.length > 0 ? (
                <div className={styles.table}>
                    <div className={styles.tableHead}>
                        <span>Business</span>
                        <span>Heard via</span>
                        <span>Status</span>
                        <span>Joined</span>
                        <span>Actions</span>
                    </div>

                    {filteredSellers.map((seller) => {
                        const busy = actionLoading === seller.email;
                        const phoneLink = whatsappLink(seller.whatsappNumber);

                        return (
                            <div key={seller.email} className={styles.row}>
                                <div className={styles.business}>
                                    <p className={styles.bizName}>{seller.businessName}</p>
                                    <p className={styles.meta}>/{seller.slug}</p>
                                    <p className={styles.meta}>{seller.email}</p>
                                    {phoneLink ? (
                                        <a className={styles.link} href={phoneLink} target="_blank" rel="noopener noreferrer">
                                            WhatsApp
                                        </a>
                                    ) : null}
                                </div>

                                <p className={styles.cell}>
                                    <span className={styles.cellLabel}>Heard via</span>
                                    {heardVia(seller)}
                                </p>

                                <p className={styles.cell}>
                                    <span className={seller.isActive ? styles.activeBadge : styles.inactiveBadge}>
                                        {seller.isActive ? "Active" : "Inactive"}
                                    </span>
                                </p>

                                <p className={styles.cell}>
                                    <span className={styles.cellLabel}>Joined</span>
                                    {formatDate(seller.joinedDate)}
                                </p>

                                <div className={styles.actions}>
                                    {seller.isActive ? (
                                        <button
                                            className={styles.deactivateBtn}
                                            disabled={busy}
                                            onClick={() => setConfirmAction({ type: "deactivate", seller })}
                                        >
                                            {busy ? "Working..." : "Deactivate"}
                                        </button>
                                    ) : (
                                        <button className={styles.activateBtn} disabled={busy} onClick={() => handleActivate(seller)}>
                                            {busy ? "Working..." : "Activate"}
                                        </button>
                                    )}
                                    <button
                                        className={styles.deleteBtn}
                                        disabled={busy}
                                        onClick={() => setConfirmAction({ type: "delete", seller })}
                                    >
                                        Delete
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : null}

            {confirmAction ? (
                <div className={styles.overlay}>
                    <div className={styles.dialog} role="dialog" aria-modal="true">
                        <h3 className={styles.dialogTitle}>
                            {confirmAction.type === "delete" ? "Delete this seller?" : "Deactivate this store?"}
                        </h3>
                        <p className={styles.dialogText}>
                            {confirmAction.type === "delete"
                                ? `${confirmAction.seller.businessName} will be removed for good: the store, products, conversations, reviews and photos. This cannot be undone.`
                                : `${confirmAction.seller.businessName} will be switched off until you activate it again.`}
                        </p>
                        <div className={styles.dialogActions}>
                            <button className={styles.ghostBtn} onClick={() => setConfirmAction(null)}>
                                Cancel
                            </button>
                            <button
                                className={confirmAction.type === "delete" ? styles.dangerBtn : styles.confirmBtn}
                                onClick={handleConfirm}
                            >
                                {confirmAction.type === "delete" ? "Yes, delete" : "Yes, deactivate"}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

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

export default AdminSellersPage;