import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { io } from "socket.io-client";
import {
    getDisputeDetailAdmin,
    sendAdminDisputeMessage,
    resolveDisputeAdmin,
    notifyDisputePartiesAdmin,
    getAdminToken,
    BASE_URL,
} from "../api/api";
import { CATEGORY_LABELS, RESOLUTION_LABELS } from "../utils/disputeLabels";
import styles from "./AdminDisputeDetailPage.module.css";

const ANSWER_LABELS = {
    yes: "Yes",
    no: "No",
    not_sure: "Not sure",
};

const formatDateTime = (value) => {
    if (!value) return "—";
    return new Date(value).toLocaleString("en-NG");
};

const naira = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

const senderLabel = (sender) => {
    if (sender === "admin") return "Support";
    if (sender === "buyer") return "Buyer";
    if (sender === "seller") return "Seller";
    return "System";
};

// only real https photo links are shown as pictures
const renderMessageContent = (content, imageClass, linkClass) => {
    const parts = content.split(/(\[img\].*?\[\/img\])/);

    return parts
        .filter((part) => part !== "")
        .map((part, index) => {
            const imgMatch = part.match(/^\[img\](.*?)\[\/img\]$/);

            if (imgMatch) {
                if (!imgMatch[1].startsWith("https://")) {
                    return <span key={index}>[image removed]</span>;
                }

                return (
                    <a key={index} href={imgMatch[1]} target="_blank" rel="noopener noreferrer" className={linkClass}>
                        <img src={imgMatch[1]} alt="evidence" className={imageClass} loading="lazy" />
                    </a>
                );
            }

            return <span key={index}>{part.replace(/\[\/?(verify|confirm)\]/g, "")}</span>;
        });
};

const Field = ({ label, children }) => (
    <div className={styles.field}>
        <p className={styles.fieldLabel}>{label}</p>
        <p className={styles.fieldValue}>{children}</p>
    </div>
);

const AdminDisputeDetailPage = () => {
    const { conversationId } = useParams();
    const [conversation, setConversation] = useState(null);
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [input, setInput] = useState("");
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState("");
    const [notifying, setNotifying] = useState(false);
    const [notifyError, setNotifyError] = useState("");

    const [resolving, setResolving] = useState(false);
    const [showSplitInput, setShowSplitInput] = useState(false);
    const [splitMode, setSplitMode] = useState("percent");
    const [splitPercent, setSplitPercent] = useState(50);
    const [splitAmount, setSplitAmount] = useState("");
    const [note, setNote] = useState("");
    const [resolveError, setResolveError] = useState("");
    const [resolved, setResolved] = useState(false);
    const [pending, setPending] = useState(null); // the decision waiting for the admin's "yes"

    const bottomRef = useRef(null);

    const loadDispute = useCallback(async () => {
        setError("");
        const data = await getDisputeDetailAdmin(conversationId);
        if (data.error) {
            setError(data.error);
        } else {
            setConversation(data.conversation);
            setMessages(data.messages);
            setResolved(!!data.conversation?.dispute?.resolvedAt);
        }
        setLoading(false);
    }, [conversationId]);

    useEffect(() => {
        loadDispute();
    }, [loadDispute]);

    // reload when the admin comes back to this tab, instead of keeping a live connection open
    useEffect(() => {
        const onFocus = () => {
            loadDispute();
        };

        window.addEventListener("focus", onFocus);
        return () => window.removeEventListener("focus", onFocus);
    }, [loadDispute]);

    // live messages: the server only lets a real admin join this room
    useEffect(() => {
        const SOCKET_URL = BASE_URL.replace(/\/api$/, "");
        const socket = io(SOCKET_URL, { transports: ["websocket"] });

        let connectedBefore = false;

        socket.on("connect", () => {
            socket.emit("join_admin_dispute", { conversationId, adminKey: getAdminToken() });
            if (connectedBefore) loadDispute();
            connectedBefore = true;
        });

        socket.on("new_message", (incoming) => {
            setMessages((prev) => (prev.some((m) => m._id === incoming._id) ? prev : [...prev, incoming]));
            if (incoming.sender === "system") loadDispute();
        });

        return () => {
            socket.disconnect();
        };
    }, [conversationId, loadDispute]);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const getTotalNaira = () => {
        return (conversation?.amount || 0) + (conversation?.shippingDetails?.deliveryFee || 0);
    };

    const handleSend = async () => {
        if (!input.trim()) return;
        setSending(true);
        setSendError("");
        const data = await sendAdminDisputeMessage(conversationId, input.trim());
        if (data.error) {
            setSendError(data.error);
        } else {
            setInput("");
            await loadDispute();
        }
        setSending(false);
    };

    const handleNotifyParties = async () => {
        setNotifying(true);
        setNotifyError("");
        const data = await notifyDisputePartiesAdmin(conversationId);
        if (data.error) {
            setNotifyError(data.error);
        } else {
            loadDispute();
        }
        setNotifying(false);
    };

    // checks the numbers, then opens the confirmation box. Nothing is sent yet
    const handleResolve = (resolution) => {
        setResolveError("");

        let confirmText = "";
        let splitPercentValue;
        let splitAmountValue;
        const totalNaira = getTotalNaira();

        if (resolution === "seller") {
            confirmText = "release all funds to the seller";
        } else if (resolution === "buyer") {
            confirmText = "refund all funds to the buyer";
        } else if (splitMode === "amount") {
            const amountNumber = Number(splitAmount);

            if (!Number.isInteger(amountNumber) || amountNumber <= 0 || amountNumber >= totalNaira) {
                setResolveError(`Enter a whole number between 1 and ${totalNaira - 1}`);
                return;
            }

            splitAmountValue = amountNumber;
            confirmText = `give the seller ${naira(amountNumber)} and refund the buyer ${naira(totalNaira - amountNumber)}`;
        } else {
            const percentNumber = Number(splitPercent);

            if (!percentNumber || percentNumber <= 0 || percentNumber >= 100) {
                setResolveError("Enter a percentage between 1 and 99");
                return;
            }

            splitPercentValue = percentNumber;
            confirmText = `give the seller ${percentNumber}% and the buyer ${100 - percentNumber}%`;
        }

        setPending({ resolution, confirmText, splitPercentValue, splitAmountValue });
    };

    const handleConfirmResolve = async () => {
        if (!pending) return;

        setResolving(true);
        const data = await resolveDisputeAdmin(
            conversationId,
            pending.resolution,
            pending.splitPercentValue,
            pending.splitAmountValue,
            note.trim()
        );
        setResolving(false);
        setPending(null);

        if (data.error) {
            setResolveError(data.error);
            return;
        }

        setResolved(true);
        loadDispute();
    };

    if (loading) return <p className={styles.stateText}>Loading dispute...</p>;

    if (error && !conversation) {
        return (
            <div className={styles.errorBox}>
                <p className={styles.errorText}>{error}</p>
                <button className={styles.ghostBtn} onClick={loadDispute}>
                    Try again
                </button>
            </div>
        );
    }

    if (!conversation) return null;

    const totalNaira = getTotalNaira();
    const deliveryFee = conversation.shippingDetails?.deliveryFee || 0;
    const answers = conversation.dispute?.answers;
    const hasAnswers = !!answers && (answers.riderCalled || answers.someoneElseReceived || answers.addressUsed);
    const riderPhone = conversation.shippingDetails?.riderPhone;
    const splitBuyerNaira = splitAmount ? totalNaira - Number(splitAmount) : totalNaira;
    const resolutionLabel = RESOLUTION_LABELS[conversation.dispute?.resolution];

    return (
        <div className={styles.page}>
            <div className={styles.topBar}>
                <Link to="/admin/disputes" className={styles.backLink}>
                    ← All disputes
                </Link>

                <span className={resolved ? styles.statusDone : styles.statusOpen}>{resolved ? "Resolved" : "Open"}</span>
            </div>

            <div className={styles.layout}>
                <section className={styles.chatPanel}>
                    <div className={styles.panelHead}>
                        <h2 className={styles.panelTitle}>Dispute chat</h2>
                        <button className={styles.ghostBtn} onClick={loadDispute}>
                            Refresh
                        </button>
                    </div>

                    <p className={styles.disputeReason}>Reason: {conversation.dispute?.reason}</p>

                    <div className={styles.messages}>
                        {messages.map((msg) => (
                            <div key={msg._id} className={`${styles.bubble} ${styles[msg.sender]}`}>
                                <p className={styles.senderLabel}>{senderLabel(msg.sender)}</p>
                                {renderMessageContent(msg.content, styles.evidenceImg, styles.evidenceLink)}
                            </div>
                        ))}
                        <div ref={bottomRef} />
                    </div>

                    {!resolved ? (
                        <div className={styles.inputRow}>
                            <textarea
                                className={styles.input}
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                placeholder="Message as Support..."
                                rows={2}
                            />
                            <button className={styles.sendBtn} onClick={handleSend} disabled={sending}>
                                {sending ? "Sending..." : "Send"}
                            </button>
                        </div>
                    ) : (
                        <p className={styles.resolvedText}>
                            This dispute has been resolved.{resolutionLabel ? ` ${resolutionLabel}.` : ""}
                        </p>
                    )}
                    {sendError ? <p className={styles.errorLine}>{sendError}</p> : null}
                </section>

                <section className={styles.detailsPanel}>
                    <h2 className={styles.panelTitle}>The dispute</h2>
                    <p className={styles.fieldValue}>
                        Raised by the {conversation.dispute?.raisedBy || "—"} on {formatDateTime(conversation.dispute?.raisedAt)}
                    </p>
                    <p className={styles.tag}>{CATEGORY_LABELS[conversation.dispute?.category] || "No type chosen"}</p>

                    {hasAnswers ? (
                        <div className={styles.answerBox}>
                            <p className={styles.fieldLabel}>Buyer's answers</p>
                            <p className={styles.answerRow}>Did the delivery person call? {ANSWER_LABELS[answers.riderCalled] || "—"}</p>
                            <p className={styles.answerRow}>Did anyone else receive a parcel? {ANSWER_LABELS[answers.someoneElseReceived] || "—"}</p>
                            <p className={styles.answerRow}>Address expected: {answers.addressUsed || "—"}</p>
                        </div>
                    ) : null}

                    <h2 className={styles.panelTitleSpaced}>Order snapshot</h2>

                    <Field label="Seller">{conversation.sellerId?.businessName}</Field>
                    <Field label="Buyer">
                        {conversation.buyerName} · {conversation.buyerEmail}
                    </Field>
                    <Field label="Delivery">
                        {conversation.deliveryAddress}, {conversation.deliveryCity} · {conversation.deliveryPhone}
                    </Field>
                    <Field label="Delivery person">
                        {conversation.shippingDetails?.riderName || "No name"}
                        {riderPhone ? ` · +${riderPhone}` : " · no phone saved"}
                    </Field>
                    <Field label="Shipped">
                        {formatDateTime(conversation.shippedAt)} · delivery window {conversation.deliveryWindowDays || 0} day(s)
                    </Field>
                    <Field label="Parcel code">{conversation.deliveryPin || "—"}</Field>
                    <Field label="Money held">
                        Products {naira(conversation.amount)} + delivery {naira(deliveryFee)} = {naira(totalNaira)}
                    </Field>

                    <p className={styles.fieldLabel}>Products ordered (as seen at order time)</p>
                    {conversation.orderedProductSnapshot?.map((item, i) => (
                        <div key={i} className={styles.snapshotItem}>
                            {item.image ? <img src={item.image} alt={item.name} className={styles.snapshotImg} /> : null}
                            <div>
                                <p className={styles.snapshotName}>
                                    {item.name} x{item.quantity}
                                </p>
                                <p className={styles.snapshotMeta}>
                                    {naira(item.price)}
                                    {item.colors?.length > 0 ? ` · ${item.colors.join(", ")}` : ""}
                                    {item.sizes?.length > 0 ? ` · Size: ${item.sizes.join(", ")}` : ""}
                                </p>
                            </div>
                        </div>
                    ))}

                    {conversation.deliveredAt ? (
                        <p className={styles.contradictionNote}>
                            Buyer confirmed delivery with the parcel code on {formatDateTime(conversation.deliveredAt)}
                        </p>
                    ) : (
                        <p className={styles.fieldValue}>The buyer has not confirmed delivery with the parcel code.</p>
                    )}

                    {!resolved ? (
                        <div className={styles.resolutionActions}>
                            <h3 className={styles.panelTitle}>Resolve dispute</h3>

                            {!conversation.dispute?.responseDeadline ? (
                                <button className={styles.ghostBtnFull} onClick={handleNotifyParties} disabled={notifying}>
                                    {notifying ? "Notifying..." : "Ask both parties to respond"}
                                </button>
                            ) : (
                                <p className={styles.deadlineText}>
                                    Both parties were asked to respond by {formatDateTime(conversation.dispute.responseDeadline)}
                                </p>
                            )}
                            {notifyError ? <p className={styles.errorLine}>{notifyError}</p> : null}

                            <textarea
                                className={styles.noteInput}
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                                placeholder="Note to both sides (optional). It is shown in the chat."
                                rows={3}
                                maxLength={500}
                            />

                            {resolveError ? <p className={styles.errorLine}>{resolveError}</p> : null}

                            <button className={styles.releaseBtn} onClick={() => handleResolve("seller")} disabled={resolving}>
                                Release full amount to seller
                            </button>
                            <button className={styles.refundBtn} onClick={() => handleResolve("buyer")} disabled={resolving}>
                                Refund full amount to buyer
                            </button>

                            {!showSplitInput ? (
                                <button className={styles.ghostBtnFull} onClick={() => setShowSplitInput(true)}>
                                    Split between both
                                </button>
                            ) : (
                                <div className={styles.splitBox}>
                                    <div className={styles.splitModeRow}>
                                        <button
                                            className={splitMode === "percent" ? styles.modeBtnActive : styles.modeBtn}
                                            onClick={() => setSplitMode("percent")}
                                        >
                                            By percent
                                        </button>
                                        <button
                                            className={splitMode === "amount" ? styles.modeBtnActive : styles.modeBtn}
                                            onClick={() => setSplitMode("amount")}
                                        >
                                            By amount (₦)
                                        </button>
                                    </div>

                                    {splitMode === "percent" ? (
                                        <div className={styles.splitRow}>
                                            <label>Seller gets</label>
                                            <input
                                                type="number"
                                                min="1"
                                                max="99"
                                                value={splitPercent}
                                                onChange={(e) => setSplitPercent(e.target.value)}
                                            />
                                            <span>% · Buyer gets {100 - splitPercent}%</span>
                                        </div>
                                    ) : (
                                        <div className={styles.splitRow}>
                                            <label>Seller gets ₦</label>
                                            <input
                                                type="number"
                                                min="1"
                                                max={totalNaira - 1}
                                                value={splitAmount}
                                                onChange={(e) => setSplitAmount(e.target.value)}
                                            />
                                            <span>· Buyer gets {naira(splitBuyerNaira)}</span>
                                        </div>
                                    )}

                                    <p className={styles.hintText}>
                                        Failed delivery that was the buyer's fault: give the seller the delivery fee plus the courier's return fee; the buyer gets the rest.
                                    </p>

                                    <button className={styles.splitConfirmBtn} onClick={() => handleResolve("split")} disabled={resolving}>
                                        Confirm split
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : null}
                </section>
            </div>

            {pending ? (
                <div className={styles.overlay}>
                    <div className={styles.dialog} role="dialog" aria-modal="true">
                        <h3 className={styles.dialogTitle}>Please confirm</h3>
                        <p className={styles.dialogText}>
                            You are about to {pending.confirmText}. This cannot be undone.
                        </p>
                        <div className={styles.dialogActions}>
                            <button className={styles.ghostBtn} onClick={() => setPending(null)} disabled={resolving}>
                                Cancel
                            </button>
                            <button className={styles.confirmBtn} onClick={handleConfirmResolve} disabled={resolving}>
                                {resolving ? "Working..." : "Yes, continue"}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
};

export default AdminDisputeDetailPage;