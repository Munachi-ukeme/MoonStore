import { useState, useEffect, useRef, useCallback } from "react";
import { IoSend, IoChevronBack } from "react-icons/io5";
import { GrAttachment } from "react-icons/gr";
import { io } from "socket.io-client";
import { useParams, useNavigate } from "react-router-dom";
import {
    getSellerChatMessages,
    sendSellerMessage,
    sendImageMessage,
    markOrderShipped,
    raiseDisputeSeller,
    cancelDisputeSeller,
    BASE_URL,
    getSellerToken,
} from "../api/api";
import styles from "./SellerChatThreadPage.module.css";
import CancelOrderModal from "../sellerComponent/CancelOrderModal";
import SellerReviewCard from "../sellerComponent/SellerReviewCard";

const MAX_IMAGE_BYTES = 300 * 1024;

const STEP_LABELS = ["Placed", "Paid", "Shipped", "Delivered", "Completed"];

const DISPUTE_CATEGORY_LABELS = {
    not_received: "Order not received",
    wrong_item: "Wrong item received",
    damaged: "Item arrived damaged",
    not_as_described: "Item not as described",
    buyer_unreachable: "The buyer could not be reached",
    buyer_refused: "The buyer refused the parcel",
    wrong_address: "The address or phone number was wrong",
    other: "Something else",
};

const PACKING_PHOTO_PREFIX = "📦 Packing photo";

const formatMoney = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

const formatDate = (value) => {
    if (!value) return "";
    return new Date(value).toLocaleDateString("en-NG", { day: "numeric", month: "short" });
};

const formatDateTime = (value) => {
    if (!value) return "";
    return new Date(value).toLocaleString("en-NG", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
    });
};

const compressImage = (file) => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = (e) => {
            const img = new Image();
            img.src = e.target.result;
            img.onload = () => {
                const canvas = document.createElement("canvas");
                let { width, height } = img;
                const MAX_DIM = 800;

                if (width > MAX_DIM || height > MAX_DIM) {
                    if (width > height) {
                        height = Math.round((height * MAX_DIM) / width);
                        width = MAX_DIM;
                    } else {
                        width = Math.round((width * MAX_DIM) / height);
                        height = MAX_DIM;
                    }
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0, width, height);

                const qualities = [0.7, 0.5, 0.3, 0.15];

                for (let i = 0; i < qualities.length; i++) {
                    const base64 = canvas.toDataURL("image/jpeg", qualities[i]);
                    const sizeInBytes = Math.round((base64.length * 3) / 4);

                    if (sizeInBytes <= MAX_IMAGE_BYTES) {
                        resolve(base64);
                        return;
                    }
                }

                reject("Image is too large even after compression. Please use a smaller photo.");
            };
            img.onerror = () => reject("Failed to load image.");
        };
        reader.onerror = () => reject("Failed to read file.");
    });
};

const SellerChatThreadPage = () => {
    const { conversationId } = useParams();
    const navigate = useNavigate();
    const [messages, setMessages] = useState([]);
    const [conversation, setConversation] = useState(null);
    const [input, setInput] = useState("");
    const [imagePreview, setImagePreview] = useState(null);
    const [pendingImage, setPendingImage] = useState(null);
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    const [fullscreenImage, setFullscreenImage] = useState(null);

    // one popup used for every instruction and every error
    const [popup, setPopup] = useState(null);

    // dispute
    const [showDisputeModal, setShowDisputeModal] = useState(false);
    const [disputeCategory, setDisputeCategory] = useState("");
    const [disputeReason, setDisputeReason] = useState("");
    const [disputeSending, setDisputeSending] = useState(false);

    // shipping
    const [showShipModal, setShowShipModal] = useState(false);
    const [shipping, setShipping] = useState(false);
    const [riderName, setRiderName] = useState("");
    const [riderPhone, setRiderPhone] = useState("");
    const [packingPhoto, setPackingPhoto] = useState(null);

    const [showCancel, setShowCancel] = useState(false);

    const chatEndRef = useRef(null);
    const fileInputRef = useRef(null);
    const packingInputRef = useRef(null);

    const showPopup = (title, text) => {
        setPopup({ title, text });
    };

    const fetchThread = useCallback(async () => {
        setError("");
        setLoading(true);
        const data = await getSellerChatMessages(conversationId);
        if (data.error) {
            setError("Could not load this order.");
        } else {
            setMessages(data.messages);
            setConversation(data.conversation);
        }
        setLoading(false);
    }, [conversationId]);

    const refreshThread = useCallback(async () => {
        const data = await getSellerChatMessages(conversationId);
        if (!data.error) {
            setMessages(data.messages);
            setConversation(data.conversation);
        }
    }, [conversationId]);

    useEffect(() => {
        fetchThread();
    }, [fetchThread]);

    useEffect(() => {
        const SOCKET_URL = BASE_URL.replace(/\/api$/, "");
        const socket = io(SOCKET_URL, { transports: ["websocket"] });

        let connectedBefore = false;

        socket.on("connect", () => {
            socket.emit("join_conversation", { conversationId, token: getSellerToken() });
            if (connectedBefore) refreshThread();
            connectedBefore = true;
        });

        socket.on("new_message", (incomingMessage) => {
            setMessages((prev) => {
                const alreadyExists = prev.some((m) => m._id === incomingMessage._id);
                if (alreadyExists) return prev;
                return [...prev, incomingMessage];
            });

            if (incomingMessage.sender === "system") {
                refreshThread();
            }
        });

        socket.on("conversation_paid", () => {
            refreshThread();
        });

        return () => {
            socket.disconnect();
        };
    }, [conversationId, refreshThread]);

    const stage = conversation?.orderStage;
    const isDisputed = stage === "disputed";

    // only the dispute chat scrolls down by itself
    useEffect(() => {
        if (isDisputed) {
            chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
    }, [messages, isDisputed]);

    const addMessageOnce = (newMessage) => {
        setMessages((prev) => (prev.some((m) => m._id === newMessage._id) ? prev : [...prev, newMessage]));
    };

    // ── dispute chat: send ──
    const handleSendAll = async () => {
        const typedText = input.trim();
        if (!typedText && !pendingImage) return;

        if (!navigator.onLine) {
            showPopup("No internet", "Please check your network and try again.");
            return;
        }

        setSending(true);

        try {
            let finalPayload = "";
            if (pendingImage) {
                finalPayload += `[img]${pendingImage}[/img]`;
            }
            if (typedText) {
                finalPayload += (finalPayload ? "\n" : "") + typedText;
            }

            let result;
            if (pendingImage) {
                result = await sendImageMessage(conversationId, null, finalPayload, "seller");
            } else {
                result = await sendSellerMessage(conversationId, finalPayload);
            }

            if (result?.status === 413) {
                showPopup("Image too large", "Please choose a smaller image.");
                return;
            }

            if (result?.error || result?.message?.blocked || typeof result?.message === "string") {
                showPopup("Message not sent", result?.error || result?.message || "Message could not be sent.");
                return;
            }

            let safeMessage;
            if (result && result.message && typeof result.message === "object") {
                safeMessage = result.message;
            } else {
                safeMessage = {
                    _id: result?._id || `temp-${Date.now()}`,
                    sender: "seller",
                    content: finalPayload,
                    createdAt: new Date().toISOString(),
                };
            }

            if (!safeMessage.content) safeMessage.content = finalPayload;

            addMessageOnce(safeMessage);

            setInput("");
            setImagePreview(null);
            setPendingImage(null);
        } catch (err) {
            console.error("Send error:", err);
            showPopup("Message not sent", "Network connection failed. Please check your internet and try again.");
        } finally {
            setSending(false);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSendAll();
        }
    };

    const handleImagePick = () => {
        fileInputRef.current.click();
    };

    const handleImageChange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            showPopup("Wrong file", "Only image files are allowed.");
            e.target.value = "";
            return;
        }
        try {
            const base64 = await compressImage(file);
            setImagePreview(base64);
            setPendingImage(base64);
        } catch (err) {
            showPopup("Image problem", typeof err === "string" ? err : "Failed to load image.");
        }
        e.target.value = "";
    };

    // ── packing photo (required to mark as shipped) ──
    const handlePackingPhotoChange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) {
            showPopup("Wrong file", "Only photos are allowed.");
            e.target.value = "";
            return;
        }
        try {
            const base64 = await compressImage(file);
            setPackingPhoto(base64);
        } catch (err) {
            showPopup("Photo problem", typeof err === "string" ? err : "Failed to load the photo.");
        }
        e.target.value = "";
    };

    const closeShipModal = () => {
        setShowShipModal(false);
        setRiderName("");
        setRiderPhone("");
        setPackingPhoto(null);
    };

    const handleMarkShipped = async () => {
        if (!riderPhone.trim()) {
            showPopup("One more step", "Enter the delivery person's phone number.");
            return;
        }

        if (!packingPhoto) {
            showPopup("Add a photo", "Take a photo of the packed parcel with the parcel code written on it. It protects you if there is a dispute.");
            return;
        }

        setShipping(true);
        const data = await markOrderShipped(conversationId, riderName.trim(), riderPhone.trim(), packingPhoto);
        setShipping(false);

        if (data.error) {
            showPopup("Could not mark as shipped", data.error);
            return;
        }

        closeShipModal();
        await refreshThread();
        showPopup("Marked as shipped", "The buyer has been told by app notification and email. Now wait for them to confirm delivery.");
    };

    // ── dispute ──
    const handleRaiseDispute = async () => {
        if (!disputeCategory) {
            showPopup("One more step", "Please choose what went wrong.");
            return;
        }

        if (!disputeReason.trim()) {
            showPopup("One more step", "Please describe the issue.");
            return;
        }

        setDisputeSending(true);
        const data = await raiseDisputeSeller(conversationId, disputeReason.trim(), disputeCategory);
        setDisputeSending(false);

        if (data.error) {
            showPopup("Dispute not sent", data.error);
            return;
        }

        setShowDisputeModal(false);
        setDisputeCategory("");
        setDisputeReason("");
        await refreshThread();
        showPopup("Dispute sent", "The payment stays on hold while MoonStore support reviews this order. You can chat below.");
    };

    const handleCancelDispute = async () => {
        const data = await cancelDisputeSeller(conversationId);

        if (data.error) {
            showPopup("Could not cancel", data.error);
            return;
        }

        await refreshThread();
        showPopup("Dispute cancelled", "The order is back to normal.");
    };

    // ── chat pieces (dispute chat only) ──
    const renderMessageContent = (content, msgId) => {
        if (!content) return null;

        let decodedContent = content;
        try {
            decodedContent = decodeURIComponent(content);
        } catch (e) {
            decodedContent = content;
        }

        const parts = decodedContent.split(/(\[img\].*?\[\/img\]|\\n|\n)/g);

        return (
            <div className={styles.messageContentWrapper}>
                {parts
                    .filter((part) => part !== "")
                    .map((part, index) => {
                        const imgMatch = part.match(/\[img\](.*?)\[\/img\]/);
                        const itemKey = `${msgId}-part-${index}`;

                        if (imgMatch) {
                            const url = imgMatch[1];
                            return (
                                <div key={itemKey} className={styles.imageWrapper}>
                                    <img
                                        src={url}
                                        alt="sent item"
                                        className={styles.thumbnailImg}
                                        onClick={() => setFullscreenImage(url)}
                                    />
                                </div>
                            );
                        }

                        if (part === "\n" || part === "\\n") return <br key={itemKey} />;

                        return <span key={itemKey} className={styles.textContent}>{part}</span>;
                    })}
            </div>
        );
    };

    const renderChatMessage = (msg) => {
        if (msg.sender === "system") {
            return (
                <div key={msg._id} className={styles.systemMessage}>
                    {renderMessageContent(msg.content, msg._id)}
                </div>
            );
        }

        const bubbleStyle = msg.sender === "seller" ? styles.sellerBubble : styles.buyerBubble;

        return (
            <div key={msg._id} className={`${styles.bubble} ${bubbleStyle}`}>
                {renderMessageContent(msg.content, msg._id)}
                <span className={styles.time}>
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
            </div>
        );
    };

    if (loading) return <div className={styles.loading}>Loading your order...</div>;

    if (error) {
        return (
            <div className={styles.errorRow}>
                <p>{error}</p>
                <button className={styles.retryBtn} onClick={fetchThread}>Try Again</button>
            </div>
        );
    }

    // ── values used by the page ──
    const orderNumber = (conversation?._id || "").slice(-6).toUpperCase();
    const items = conversation?.orderedProductSnapshot || [];
    const deliveryFee = conversation?.shippingDetails?.deliveryFee || 0;
    const itemsTotal = conversation?.amount || 0;
    const orderTotal = itemsTotal + deliveryFee;
    const zone = conversation?.shippingDetails?.selectedOption;
    const dispute = conversation?.dispute;
    const savedRiderName = conversation?.shippingDetails?.riderName;
    const savedRiderPhone = conversation?.shippingDetails?.riderPhone;

    const getProgressIndex = () => {
        if (stage === "released") return 4;
        if (stage === "delivered") return 3;
        if (stage === "shipped") return 2;
        if (stage === "payment_held") return 1;
        if (stage === "disputed" || stage === "refunded") {
            if (conversation?.deliveredAt) return 3;
            if (conversation?.shippedAt) return 2;
            if (conversation?.paidAt) return 1;
            return 0;
        }
        return 0;
    };

    const progressIndex = getProgressIndex();
    const allDone = stage === "released";

    const stepDates = [
        conversation?.createdAt,
        conversation?.paidAt,
        conversation?.shippedAt,
        conversation?.deliveredAt,
        conversation?.releasedAt,
    ];

        // the seller cancelled but the refund has not come back yet
    const isCancelled = !!conversation?.cancelledBy && stage === "payment_held";

    const getStatusLine = () => {
        if (isCancelled) return "Order cancelled";
        if (stage === "payment_held") return "Paid. Ready to ship";
        if (stage === "shipped") return "Shipped";
        if (stage === "delivered") return "Delivered";
        if (stage === "released") return "Completed";
        if (stage === "disputed") return "Dispute open";
        if (stage === "refunded") return "Refunded to the buyer";
        return "";
    };

    const getStatusClass = () => {
        if (stage === "released") return styles.statusGreen;
        if (stage === "disputed") return styles.statusRed;
        if (stage === "refunded" || isCancelled) return styles.statusGrey;
        return styles.statusPurple;
    };

    const canRaiseDispute = stage === "shipped" || stage === "delivered";
    const canCancelDispute = isDisputed && dispute?.raisedBy === "seller";

    // the packing photo is saved as a message that starts with a fixed label
    const packingMessage = messages.find(
        (m) => typeof m.content === "string" && m.content.startsWith(PACKING_PHOTO_PREFIX)
    );
    const packingMatch = packingMessage ? packingMessage.content.match(/\[img\](.*?)\[\/img\]/) : null;
    const packingPhotoUrl = packingMatch ? packingMatch[1] : null;

    // dispute chat shows only what was said after the dispute started
    const disputeStartMs = dispute?.raisedAt ? new Date(dispute.raisedAt).getTime() - 5000 : null;
    const disputeMessages = disputeStartMs === null
        ? []
        : messages.filter(
            (m) => new Date(m.createdAt).getTime() >= disputeStartMs && !String(m.content).startsWith(PACKING_PHOTO_PREFIX)
        );

    // ── blocks of the page ──
    const renderTracker = () => (
        <div className={styles.tracker}>
            {STEP_LABELS.map((label, index) => {
                const isDone = allDone || index < progressIndex;
                const isCurrent = !allDone && index === progressIndex;
                const stepClass = isDone ? styles.stepDone : isCurrent ? styles.stepCurrent : styles.stepTodo;
                const date = index <= progressIndex ? formatDate(stepDates[index]) : "";

                return (
                    <div key={label} className={`${styles.step} ${stepClass}`}>
                        <span className={styles.dot}>{isDone ? "✓" : index + 1}</span>
                        <span className={styles.stepLabel}>{label}</span>
                        <span className={styles.stepDate}>{date}</span>
                    </div>
                );
            })}
        </div>
    );

    const renderPackingPhoto = () => {
        if (!packingPhotoUrl) return null;

        return (
            <div className={styles.photoBox}>
                <p className={styles.smallLabel}>Your packing photo</p>
                <img
                    src={packingPhotoUrl}
                    alt="packed parcel"
                    className={styles.packingThumb}
                    onClick={() => setFullscreenImage(packingPhotoUrl)}
                />
            </div>
        );
    };

    const renderActionCard = () => {

        if (isCancelled) {
            return (
                <div className={styles.card}>
                    <p className={styles.cardTitle}>Order cancelled</p>
                    <p className={styles.cardText}>
                        {conversation?.cancelReason ? `You cancelled this order. Reason: ${conversation.cancelReason}. ` : "You cancelled this order. "}
                        The buyer is refunded, except the escrow service fee.
                    </p>
                </div>
            );
        }


        if (stage === "payment_held") {
            return (
                <div className={styles.card}>
                    <p className={styles.cardTitle}>New paid order. Ship it</p>
                    <p className={styles.cardText}>
                        The buyer has paid and the money is held safely.
                        {conversation?.shipDeadlineAt
                            ? ` Mark it as shipped before ${formatDateTime(conversation.shipDeadlineAt)}, or the buyer is refunded automatically.`
                            : ""}
                    </p>

                    {conversation?.deliveryPin ? (
                        <div className={styles.pinBox}>
                            <p className={styles.smallLabel}>Parcel code</p>
                            <p className={styles.pinValue}>{conversation.deliveryPin}</p>
                            <p className={styles.noteText}>
                                Write this code on the parcel, with the buyer's name and phone number. Take a photo of the packed parcel. You will add it when you mark the order as shipped.
                            </p>
                        </div>
                    ) : null}

                    <button className={styles.primaryBtn} onClick={() => setShowShipModal(true)}>
                        Mark as shipped
                    </button>
                    <button className={styles.dangerBtn} onClick={() => setShowCancel(true)}>
                        Cancel order
                    </button>
                </div>
            );
        }

        if (stage === "shipped") {
            return (
                <div className={styles.card}>
                    <p className={styles.cardTitle}>Shipped. Waiting for the buyer</p>
                    <p className={styles.cardText}>
                        The buyer confirms delivery with the parcel code. If they do not, the money is released to you automatically
                        {conversation?.autoReleaseAt ? ` at ${formatDateTime(conversation.autoReleaseAt)}` : ""}.
                    </p>

                    {savedRiderPhone ? (
                        <div className={styles.pinBox}>
                            <p className={styles.smallLabel}>Delivery person</p>
                            <p className={styles.riderName}>{savedRiderName || "Delivery person"} · +{savedRiderPhone}</p>
                        </div>
                    ) : null}

                    {renderPackingPhoto()}
                </div>
            );
        }

        if (stage === "delivered") {
            return (
                <div className={styles.card}>
                    <p className={styles.cardTitle}>Delivery confirmed</p>
                    <p className={styles.cardText}>
                        {conversation?.autoReleaseAt
                            ? `The buyer confirmed delivery. Your payment is released automatically at ${formatDateTime(conversation.autoReleaseAt)}, unless the buyer raises a dispute before then.`
                            : "The buyer confirmed delivery. Your payment is released after the dispute window, unless the buyer raises a dispute."}
                    </p>
                    {renderPackingPhoto()}
                </div>
            );
        }

            if (stage === "released") {
            return (
                <>
                    <div className={styles.card}>
                        <p className={styles.cardTitle}>Payment released to you</p>
                        <p className={styles.cardText}>The money is on its way to your bank account. It can take a little time to show.</p>
                    </div>
                    <SellerReviewCard conversationId={conversationId} />
                </>
            );
        }

        if (stage === "refunded") {
            return (
                <div className={styles.card}>
                    <p className={styles.cardTitle}>Refunded to the buyer</p>
                    <p className={styles.cardText}>
                        {conversation?.cancelReason ? `Reason: ${conversation.cancelReason}. ` : ""}
                        This order was refunded, so no payment comes to you.
                    </p>
                </div>
            );
        }

        return null;
    };

    const renderDisputeSection = () => {
        if (!dispute?.raisedAt) return null;

        return (
            <div className={styles.card}>
                <p className={styles.cardTitle}>{isDisputed ? "Dispute" : "Dispute history"}</p>
                <p className={styles.cardText}>
                    {DISPUTE_CATEGORY_LABELS[dispute.category] || "Dispute"} · opened {formatDateTime(dispute.raisedAt)} by the {dispute.raisedBy}
                </p>
                <p className={styles.cardText}>{dispute.reason}</p>

                {isDisputed ? (
                    <p className={styles.noteText}>
                        The payment stays on hold. You, the buyer and MoonStore support can all write below. Please be polite and add photos if they help.
                    </p>
                ) : null}

                {!isDisputed && dispute.resolvedAt ? (
                    <p className={styles.noteText}>
                        {dispute.resolution === "refunded_to_buyer"
                            ? "Resolved: refunded to the buyer."
                            : dispute.resolution === "released_to_seller"
                                ? "Resolved: paid to you."
                                : "This dispute is closed."}
                    </p>
                ) : null}

                <div className={styles.chatList}>
                    {disputeMessages.map((msg) => renderChatMessage(msg))}
                    <div ref={chatEndRef} />
                </div>

                {isDisputed ? (
                    <div className={styles.inputBar}>
                        {imagePreview ? (
                            <div className={styles.imagePreviewBox}>
                                <img src={imagePreview} alt="preview" className={styles.previewThumb} />
                                <span className={styles.previewLabel}>Ready to send</span>
                                <button
                                    className={styles.cancelPreviewBtn}
                                    onClick={() => {
                                        setImagePreview(null);
                                        setPendingImage(null);
                                    }}
                                >
                                    ✕
                                </button>
                            </div>
                        ) : null}

                        <div className={styles.inputRow}>
                            <input
                                type="file"
                                accept="image/*"
                                ref={fileInputRef}
                                onChange={handleImageChange}
                                className={styles.hiddenFileInput}
                            />
                            <div className={styles.inputWrapper}>
                                <button
                                    className={styles.imageBtn}
                                    onClick={handleImagePick}
                                    disabled={sending}
                                    title="Send image"
                                >
                                    <GrAttachment size={18} color="#000000" />
                                </button>
                                <textarea
                                    className={styles.input}
                                    value={input}
                                    onChange={(e) => setInput(e.target.value)}
                                    onKeyDown={handleKeyDown}
                                    placeholder="Type a message..."
                                    rows={1}
                                />
                            </div>
                            <button className={styles.sendBtn} onClick={handleSendAll} disabled={sending}>
                                <IoSend size={18} color="#fff" />
                            </button>
                        </div>
                    </div>
                ) : null}

                {canCancelDispute ? (
                    <button className={styles.dangerBtn} onClick={handleCancelDispute}>
                        Cancel my dispute
                    </button>
                ) : null}
            </div>
        );
    };

    return (
        <div className={styles.page}>
                      <div className={styles.header}>
                <button className={styles.backBtn} onClick={() => navigate("/dashboard/inbox")} aria-label="Back to orders">
                    <IoChevronBack />
                </button>
                <h1 className={styles.headerTitle}>Order #{orderNumber}</h1>
            </div>

            <div className={styles.content}>
                <div className={styles.colMain}>
                <div className={styles.card}>
                    <div className={styles.orderTop}>
                        <div>
                            <p className={styles.orderNumber}>Order #{orderNumber}</p>
                            <p className={styles.orderMeta}>
                                Paid {formatDate(conversation?.paidAt)} · {formatMoney(orderTotal)}
                            </p>
                        </div>
                        <span className={`${styles.statusPill} ${getStatusClass()}`}>{getStatusLine()}</span>
                    </div>

                    {renderTracker()}
                </div>

                {renderActionCard()}

                {canRaiseDispute ? (
                    <button className={styles.dangerBtn} onClick={() => setShowDisputeModal(true)}>
                        Problem with this order? Raise a dispute
                    </button>
                ) : null}

                {renderDisputeSection()}

                </div>

                <div className={styles.colSide}>
                <div className={styles.card}>
                    <p className={styles.cardTitle}>Items to pack</p>
                    {items.map((item, index) => (
                        <div key={`${item.productId || "item"}-${index}`} className={styles.itemRow}>
                            {item.image ? (
                                <img src={item.image} alt={item.name} className={styles.itemImg} />
                            ) : (
                                <span className={styles.itemImgEmpty} />
                            )}
                            <div className={styles.itemInfo}>
                                <p className={styles.itemName}>{item.name}</p>
                                <p className={styles.itemMeta}>
                                    {[
                                        item.colors && item.colors.length > 0 ? item.colors.join(", ") : "",
                                        item.sizes && item.sizes.length > 0 ? item.sizes.join(", ") : "",
                                        `Qty ${item.quantity}`,
                                    ].filter(Boolean).join(" · ")}
                                </p>
                            </div>
                            <p className={styles.itemPrice}>{formatMoney(item.price * item.quantity)}</p>
                        </div>
                    ))}
                </div>

                <div className={styles.card}>
                    <p className={styles.cardTitle}>Deliver to</p>
                    <p className={styles.detailText}>{conversation?.buyerName}</p>
                    <p className={styles.detailText}>
                        {[conversation?.deliveryAddress, conversation?.deliveryCity].filter(Boolean).join(", ")}
                    </p>
                    {conversation?.deliveryPhone ? (
                        <a className={styles.callLink} href={`tel:${conversation.deliveryPhone}`}>
                            Call {conversation.deliveryPhone}
                        </a>
                    ) : null}
                    {zone?.label ? (
                        <p className={styles.noteText}>
                            Delivery zone: {zone.label}
                            {zone.estimatedDays ? ` (about ${zone.estimatedDays} day(s))` : ""}
                        </p>
                    ) : null}
                </div>

                <div className={styles.card}>
                    <p className={styles.cardTitle}>Order summary</p>
                    <div className={styles.summaryRow}>
                        <span>Items</span>
                        <span>{formatMoney(itemsTotal)}</span>
                    </div>
                    <div className={styles.summaryRow}>
                        <span>Delivery</span>
                        <span>{formatMoney(deliveryFee)}</span>
                    </div>
                    <div className={`${styles.summaryRow} ${styles.summaryTotal}`}>
                        <span>Buyer paid</span>
                    <span>{formatMoney(orderTotal)}</span>
                    </div>
                </div>
                </div>
            </div>

            {popup ? (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <h3>{popup.title}</h3>
                        <p>{popup.text}</p>
                        <div className={styles.modalActions}>
                            <button className={styles.okBtn} onClick={() => setPopup(null)}>
                                OK
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

            {showShipModal ? (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <h3>Mark as shipped</h3>
                        <p>
                            Only continue if you have handed this order to a rider or courier, with the parcel code written on the parcel. The buyer is told by SMS and email and sees the delivery person's number. Marking an order shipped when it is not is your responsibility.
                        </p>
                        <input
                            className={styles.textInput}
                            type="text"
                            placeholder="Delivery person's name (optional)"
                            value={riderName}
                            maxLength={60}
                            onChange={(e) => setRiderName(e.target.value)}
                        />
                        <input
                            className={styles.textInput}
                            type="tel"
                            placeholder="Delivery person's phone number"
                            value={riderPhone}
                            maxLength={16}
                            onChange={(e) => setRiderPhone(e.target.value)}
                        />

                        <p className={styles.fieldLabel}>Photo of the packed parcel (required)</p>
                        <input
                            type="file"
                            accept="image/*"
                            ref={packingInputRef}
                            onChange={handlePackingPhotoChange}
                            className={styles.hiddenFileInput}
                        />
                        {packingPhoto ? (
                            <img src={packingPhoto} alt="packed parcel" className={styles.packingThumb} />
                        ) : null}
                        <button
                            className={styles.secondaryBtn}
                            onClick={() => packingInputRef.current.click()}
                        >
                            {packingPhoto ? "Change photo" : "Take or choose a photo"}
                        </button>

                        <div className={styles.modalActions}>
                            <button className={styles.cancelBtn} onClick={closeShipModal}>
                                Cancel
                            </button>
                            <button
                                className={styles.okBtn}
                                onClick={handleMarkShipped}
                                disabled={shipping}
                            >
                                {shipping ? "Saving..." : "Yes, it's shipped"}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

            {showDisputeModal ? (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <h3>Raise a dispute</h3>
                        <p>Tell us what went wrong with this order. The payment stays on hold while we review.</p>

                        <p className={styles.fieldLabel}>What went wrong?</p>
                        <select
                            className={styles.selectInput}
                            value={disputeCategory}
                            onChange={(e) => setDisputeCategory(e.target.value)}
                        >
                            <option value="">Choose one</option>
                            <option value="buyer_unreachable">The buyer could not be reached</option>
                            <option value="buyer_refused">The buyer refused the parcel</option>
                            <option value="wrong_address">The address or phone number was wrong</option>
                            <option value="other">Something else</option>
                        </select>

                        <textarea
                            className={styles.reportInput}
                            value={disputeReason}
                            onChange={(e) => setDisputeReason(e.target.value)}
                            placeholder="Describe the issue. You can send photos in the chat after you submit."
                            rows={4}
                        />

                        <div className={styles.modalActions}>
                            <button className={styles.cancelBtn} onClick={() => setShowDisputeModal(false)}>
                                Cancel
                            </button>
                            <button
                                className={styles.submitBtn}
                                onClick={handleRaiseDispute}
                                disabled={disputeSending}
                            >
                                {disputeSending ? "Submitting..." : "Submit dispute"}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

            {showCancel ? (
                <CancelOrderModal
                    conversationId={conversationId}
                    onClose={() => setShowCancel(false)}
                    onDone={() => {
                        setShowCancel(false);
                        fetchThread();
                    }}
                />
            ) : null}

            {fullscreenImage ? (
                <div className={styles.fullscreenOverlay} onClick={() => setFullscreenImage(null)}>
                    <button className={styles.fullscreenClose} onClick={() => setFullscreenImage(null)}>✕</button>
                    <img src={fullscreenImage} alt="fullscreen" className={styles.fullscreenImg} />
                </div>
            ) : null}
        </div>
    );
};

export default SellerChatThreadPage;