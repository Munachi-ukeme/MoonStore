import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate, useLocation, Link } from "react-router-dom";
import { IoSend, IoArrowBack, IoAttachOutline, IoBagHandleOutline } from "react-icons/io5";
import { io } from "socket.io-client";
import { getConversationMessages, sendBuyerMessage, reportConversation, sendImageMessage, verifyBuyerIdentity, confirmDelivery, BASE_URL, raiseDisputeBuyer, cancelDisputeBuyer, refreshPaymentDetails, requestConfirmLink, continuePayment } from "../api/api";
import { getOrCreateSessionId } from "../utils/session";
import OrderReviewCard from "../buyerComponent/OrderReviewCard";
import PushPrompt from "./PushPrompt";
import styles from "./BuyerChatPage.module.css";

const MAX_IMAGE_BYTES = 300 * 1024;

const ESCROWPAY_BUTTON_BASE = "https://docs.escrowpay.app/brand/checkout-button";

// keep this the same as UNPAID_EXPIRY_HOURS in the backend file utils/orderConfig.js
const UNPAID_EXPIRY_HOURS = 24;

const STEP_LABELS = ["Placed", "Paid", "Shipped", "Delivered", "Completed"];

const DISPUTE_CATEGORY_LABELS = {
    not_received: "Order not received",
    wrong_item: "Wrong item received",
    damaged: "Item arrived damaged",
    not_as_described: "Item not as described",
    other: "Something else",
};

// reads the lines of the payment message the server writes (bank, account, amounts)
const parsePayment = (content) => {
    const pick = (pattern) => {
        const match = content.match(pattern);
        return match ? match[1].trim() : "";
    };
    const feeMatch = content.match(/Order total ₦(\d[\d,]*(?:\.\d+)?) \+ (?:escrow|payment) fee ₦(\d[\d,]*(?:\.\d+)?)/);

    return {
        bank: pick(/Bank:\s*(.+)/),
        accountNumber: pick(/Account Number:\s*(\d+)/),
        accountName: pick(/Account Name:\s*(.+)/),
        amount: pick(/Amount:\s*₦(\d[\d,]*(?:\.\d+)?)/),
        orderTotal: feeMatch ? feeMatch[1] : "",
        fee: feeMatch ? feeMatch[2] : "",
    };
};

// word for word from Schedule 3 of the EscrowPay agreement. Never change this text
const FUNDS_WORDING = "Your payment is held by Rubies Microfinance Bank, licensed by the Central Bank of Nigeria, and released to the seller once you confirm delivery.";
const FUNDS_WORDING_SHORT = "Held by Rubies MFB, a CBN licensed bank, until you confirm delivery.";

// only real photos are shown in the chat: a saved photo (data:image) or an https link
const isSafeImage = (url) => url.startsWith("data:image/") || url.startsWith("https://");

// a product link inside a message must look like sellerSlug/productSlug
const isSafeProductPath = (path) => /^[a-z0-9-]+\/[a-z0-9-]+$/i.test(path);

const formatMoney = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;

const formatDate = (value) => {
    if (!value) return "";
    return new Date(value).toLocaleDateString("en-NG", { day: "numeric", month: "short" });
};

const formatTime = (value) =>
    new Date(value).toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit" });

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

const BuyerChatPage = () => {
    const { slug, conversationId } = useParams();
    const [messages, setMessages] = useState([]);
    const [conversation, setConversation] = useState(null);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    const [now, setNow] = useState(Date.now());

    // one popup used for every instruction and every error
    const [popup, setPopup] = useState(null);

    // report seller
    const [showReportModal, setShowReportModal] = useState(false);
    const [buyerPhone, setBuyerPhone] = useState("");
    const [reportReason, setReportReason] = useState("");
    const [reportSending, setReportSending] = useState(false);

    // images in the dispute chat
    const [imagePreview, setImagePreview] = useState(null);
    const [pendingImage, setPendingImage] = useState(null);
    const [fullscreenImage, setFullscreenImage] = useState(null);

    // dispute
    const [showDisputeModal, setShowDisputeModal] = useState(false);
    const [disputeCategory, setDisputeCategory] = useState("");
    const [disputeReason, setDisputeReason] = useState("");
    const [disputeSending, setDisputeSending] = useState(false);
    const [riderCalledAnswer, setRiderCalledAnswer] = useState("");
    const [someoneElseAnswer, setSomeoneElseAnswer] = useState("");
    const [addressAnswer, setAddressAnswer] = useState("");

    // payment
    const [refreshingPayment, setRefreshingPayment] = useState(false);
    const [copied, setCopied] = useState(false);

    // email link
    const [confirmSent, setConfirmSent] = useState(false);
    const [confirmLoading, setConfirmLoading] = useState(false);

    // identity verification
    const [dobValue, setDobValue] = useState("");
    const [ninValue, setNinValue] = useState("");
    const [consentChecked, setConsentChecked] = useState(false);
    const [verifySubmitting, setVerifySubmitting] = useState(false);

    // delivery confirmation
    const [showPinModal, setShowPinModal] = useState(false);
    const [pinInput, setPinInput] = useState("");
    const [pinSubmitting, setPinSubmitting] = useState(false);

    const fileInputRef = useRef(null);
    const chatEndRef = useRef(null);
    const location = useLocation();
    const sessionId = location.state?.sessionId || getOrCreateSessionId();
    const SOCKET_URL = BASE_URL.replace(/\/api$/, "");

    const navigate = useNavigate();

    const showPopup = (title, text) => {
        setPopup({ title, text });
    };

    const fetchMessages = useCallback(async () => {
        setError("");
        setLoading(true);
        const data = await getConversationMessages(conversationId, sessionId);
        if (data.error) {
            setError("Could not load this order.");
        } else {
            setMessages(data.messages);
            setConversation(data.conversation);
        }
        setLoading(false);
    }, [conversationId, sessionId]);

    const refreshConversation = useCallback(async () => {
        const data = await getConversationMessages(conversationId, sessionId);
        if (!data.error) {
            setMessages(data.messages);
            setConversation(data.conversation);
        }
    }, [conversationId, sessionId]);

    useEffect(() => {
        fetchMessages();
    }, [fetchMessages]);

    useEffect(() => {
        const socket = io(SOCKET_URL, { transports: ["websocket"] });

        let connectedBefore = false;

        socket.on("connect", () => {
            socket.emit("join_conversation", { conversationId, sessionId });
            if (connectedBefore) refreshConversation();
            connectedBefore = true;
        });

        socket.on("new_message", (incomingMessage) => {
            setMessages((prev) => {
                const alreadyExists = prev.some((m) => m._id === incomingMessage._id);
                if (alreadyExists) return prev;
                return [...prev, incomingMessage];
            });

            if (incomingMessage.sender === "system") {
                refreshConversation();
            }
        });

        socket.on("conversation_paid", () => {
            refreshConversation();
        });

        return () => {
            socket.disconnect();
        };
    }, [SOCKET_URL, conversationId, sessionId, refreshConversation]);

    useEffect(() => {
        const onFocus = () => {
            refreshConversation();
        };

        window.addEventListener("focus", onFocus);
        return () => window.removeEventListener("focus", onFocus);
    }, [refreshConversation]);

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 15000);
        return () => clearInterval(timer);
    }, []);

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

    // ── dispute chat: send image ──
    const handleSendImage = async () => {
        if (!pendingImage) return;

        if (!navigator.onLine) {
            showPopup("No internet", "Please check your network and try again.");
            return;
        }

        const wrapped = `[img]${pendingImage}[/img]`;

        try {
            const result = await sendImageMessage(conversationId, sessionId, wrapped, "buyer");

            if (result?.status === 413) {
                showPopup("Image too large", "Please choose a smaller image.");
                return;
            }

            if (result?.error || result?.message?.blocked || typeof result?.message === "string") {
                showPopup("Image not sent", result?.error || result?.message || "Image could not be sent.");
                return;
            }

            let safeMessage;
            if (result && result.message && typeof result.message === "object") {
                safeMessage = result.message;
            } else {
                safeMessage = {
                    _id: result?._id || `temp-img-${Date.now()}`,
                    sender: "buyer",
                    content: wrapped,
                    createdAt: new Date().toISOString(),
                };
            }

            if (!safeMessage.content) safeMessage.content = wrapped;

            addMessageOnce(safeMessage);
            setImagePreview(null);
            setPendingImage(null);
        } catch (err) {
            console.error("Image send error:", err);
            showPopup("Image not sent", "Network connection failed. Please check your internet and try again.");
        }
    };

    // ── dispute chat: send text ──
    const handleSend = async () => {
        if (!input.trim()) return;
        const typedText = input.trim();

        try {
            const data = await sendBuyerMessage(conversationId, sessionId, typedText);

            if (data?.error || typeof data?.message === "string") {
                showPopup("Message not sent", data.error || data.message);
                return;
            }

            let safeMessage;
            if (data && data.message && typeof data.message === "object") {
                safeMessage = data.message;
            } else {
                safeMessage = {
                    _id: `temp-${Date.now()}`,
                    sender: "buyer",
                    content: typedText,
                    createdAt: new Date().toISOString(),
                };
            }

            if (!safeMessage.content) {
                safeMessage.content = typedText;
            }

            addMessageOnce(safeMessage);
            setInput("");
        } catch (err) {
            console.error("Chat send error:", err);
            showPopup("Message not sent", "Please check your internet and try again.");
        }
    };

    const handleSendAll = async () => {
        if (!input.trim() && !pendingImage) return;
        setSending(true);

        try {
            if (pendingImage) {
                await handleSendImage();
            }
            if (input.trim()) {
                await handleSend();
            }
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

    // ── report seller ──
    const handleReport = async () => {
        if (!reportReason.trim() || !buyerPhone.trim()) return;
        setReportSending(true);
        const data = await reportConversation(conversationId, sessionId, reportReason.trim(), buyerPhone.trim());
        setReportSending(false);

        if (data.error) {
            showPopup("Report not sent", data.error);
            return;
        }

        setShowReportModal(false);
        setBuyerPhone("");
        setReportReason("");
        showPopup("Report sent", "Our team will review this order.");
    };

    // ── dispute ──
    const resetDisputeForm = () => {
        setDisputeCategory("");
        setDisputeReason("");
        setRiderCalledAnswer("");
        setSomeoneElseAnswer("");
        setAddressAnswer("");
    };

    const handleRaiseDispute = async () => {
        if (!disputeCategory) {
            showPopup("One more step", "Please choose what went wrong.");
            return;
        }

        if (!disputeReason.trim()) {
            showPopup("One more step", "Please describe the issue.");
            return;
        }

        let answers;

        if (disputeCategory === "not_received") {
            if (!riderCalledAnswer || !someoneElseAnswer || !addressAnswer.trim()) {
                showPopup("One more step", "Please answer the three questions.");
                return;
            }

            answers = {
                riderCalled: riderCalledAnswer,
                someoneElseReceived: someoneElseAnswer,
                addressUsed: addressAnswer.trim(),
            };
        }

        setDisputeSending(true);
        const data = await raiseDisputeBuyer(conversationId, sessionId, disputeReason.trim(), disputeCategory, answers);
        setDisputeSending(false);

        if (data.error) {
            showPopup("Dispute not sent", data.error);
            return;
        }

        setShowDisputeModal(false);
        resetDisputeForm();
        await refreshConversation();
        showPopup("Dispute sent", "Your payment stays on hold while our team reviews this order. You can chat with us below.");
    };

    const handleCancelDispute = async () => {
        const data = await cancelDisputeBuyer(conversationId, sessionId);

        if (data.error) {
            showPopup("Could not cancel", data.error);
            return;
        }

        await refreshConversation();
        showPopup("Dispute cancelled", "Your order is back to normal.");
    };

    // ── identity check ──
    const handleVerifySubmit = async () => {
        if (!/^\d{11}$/.test(ninValue.trim())) {
            showPopup("Check your NIN", "Enter your 11-digit NIN.");
            return;
        }
        if (!dobValue) {
            showPopup("Check your date of birth", "Enter your date of birth as it is on your NIN record.");
            return;
        }
        if (!consentChecked) {
            showPopup("One more step", "Tick the box to agree, then try again.");
            return;
        }

        setVerifySubmitting(true);

        try {
            const data = await verifyBuyerIdentity(conversationId, sessionId, {
                identifier: ninValue.trim(),
                dateOfBirth: dobValue,
                consent: true,
            });

            if (data?.error) {
                showPopup("Could not verify you", data.error);
                setVerifySubmitting(false);
                return;
            }

            setNinValue("");
            await refreshConversation();
            setVerifySubmitting(false);
            showPopup("Identity verified", "Your payment details are ready. Tap Pay with EscrowPay to continue.");
        } catch (err) {
            console.error("Verify error:", err);
            showPopup("Something went wrong", "Please try again.");
            setVerifySubmitting(false);
        }
    };

    // ── email link (for buyers who are already verified) ──
    const handleRequestConfirmLink = async () => {
        setConfirmLoading(true);

        const data = await requestConfirmLink(conversationId, sessionId);

        setConfirmLoading(false);

        if (data?.error) {
            showPopup("Link not sent", data.error);
            return;
        }

        setConfirmSent(true);
        showPopup(
            "Check your email",
            "We sent a link to your email. Open it and you will come back to this order automatically. The link works for 20 minutes."
        );
    };

    const handleContinuePayment = async () => {
        setConfirmLoading(true);

        const data = await continuePayment(conversationId, sessionId);

        if (data?.error) {
            showPopup("Could not continue", data.error);
            setConfirmLoading(false);
            return;
        }

        await refreshConversation();
        setConfirmLoading(false);
    };

    const handleRefreshPayment = async () => {
        setRefreshingPayment(true);

        const data = await refreshPaymentDetails(conversationId, sessionId);

        if (data?.error) {
            showPopup("Could not get new details", data.error);
        } else {
            await refreshConversation();
        }

        setRefreshingPayment(false);
    };

    const handleCopyAccountNumber = async (accountNumber) => {
        try {
            await navigator.clipboard.writeText(accountNumber);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            showPopup("Could not copy", `Please copy it by hand: ${accountNumber}`);
        }
    };

    // ── delivery confirmation ──
    const handleConfirmDelivery = async () => {
        if (!pinInput.trim()) {
            showPopup("Enter the code", "Type the 4-digit parcel code written on your parcel.");
            return;
        }

        setPinSubmitting(true);

        try {
            const data = await confirmDelivery(conversationId, sessionId, pinInput.trim());

            if (data?.error) {
                showPopup("Code not accepted", data.error);
                setPinSubmitting(false);
                return;
            }

            setShowPinModal(false);
            setPinInput("");
            setPinSubmitting(false);
            await refreshConversation();
            showPopup("Delivery confirmed", "Thank you. If anything is wrong with your order, you can still raise a dispute before the window closes.");
        } catch (err) {
            console.error("Confirm delivery error:", err);
            showPopup("Something went wrong", "Please try again.");
            setPinSubmitting(false);
        }
    };

    // ── chat message pieces (dispute chat only) ──
    const renderMessageContent = (content, msgId) => {
        if (!content) return null;

        let decodedContent = content;
        try {
            decodedContent = decodeURIComponent(content);
        } catch (e) {
            decodedContent = content;
        }

        const parts = decodedContent.split(/(\[img\].*?\[\/img\]|\[product\].*?\[\/product\]|\\n|\n)/g);

        return (
            <div className={styles.messageContentWrapper}>
                {parts
                    .filter((part) => part !== "")
                    .map((part, index) => {
                        const imgMatch = part.match(/\[img\](.*?)\[\/img\]/);
                        const productMatch = part.match(/\[product\](.*?)\|(.*?)\[\/product\]/);
                        const itemKey = `${msgId}-part-${index}`;

                        if (imgMatch) {
                            const url = imgMatch[1];

                            if (!isSafeImage(url)) return null;

                            return (
                                <div key={itemKey} className={styles.imageWrapper}>
                                    <img
                                        src={url}
                                        alt="attachment"
                                        className={styles.thumbnailImg}
                                        onClick={() => setFullscreenImage(url)}
                                    />
                                </div>
                            );
                        }

                        if (productMatch) {
                            const path = productMatch[1];
                            const name = productMatch[2];

                            if (!isSafeProductPath(path)) {
                                return <span key={itemKey} className={styles.textContent}>{name}</span>;
                            }

                            return (
                                <Link key={itemKey} to={`/${path}`} className={styles.productLink}>
                                    {name}
                                </Link>
                            );
                        }

                        if (part === "\n" || part === "\\n") {
                            return <br key={itemKey} />;
                        }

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

        const bubbleStyle = msg.sender === "buyer" ? styles.buyerBubble : styles.sellerBubble;

        return (
            <div key={msg._id} className={`${styles.bubble} ${bubbleStyle}`}>
                {renderMessageContent(msg.content, msg._id)}
                <span className={styles.time}>
                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
            </div>
        );
    };

    if (loading) {
        return (
            <div className={styles.page}>
                <div className={styles.header} />
                <div className={styles.content}>
                    <div className={styles.skeletonCard} />
                    <div className={styles.skeletonCard} />
                    <div className={styles.skeletonCard} />
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className={styles.errorRow}>
                <p className={styles.errorText}>{error}</p>
                <button className={styles.retryBtn} onClick={fetchMessages}>
                    Try again
                </button>
            </div>
        );
    }

    // ── values used by the page ──
    const seller = conversation?.sellerId;
    const storeName = seller?.businessName || slug;
    const orderNumber = (conversation?._id || "").slice(-6).toUpperCase();
    const items = conversation?.orderedProductSnapshot || [];
    const deliveryFee = conversation?.shippingDetails?.deliveryFee || 0;
    const itemsTotal = conversation?.amount || 0;
    const orderTotal = itemsTotal + deliveryFee;
    const zone = conversation?.shippingDetails?.selectedOption;
    const riderName = conversation?.shippingDetails?.riderName;
    const riderPhone = conversation?.shippingDetails?.riderPhone;
    const dispute = conversation?.dispute;

    const hasPayment = !!conversation?.escrowTransactionId;
    const buyerVerified = !!conversation?.buyerVerified;
    const sessionTrusted = !!conversation?.sessionTrusted;

    // how far the order got, 0 to 4 (used by the tracker)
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
        if (stage === "awaiting_payment") return "Waiting for your payment";
        if (stage === "expired") return "Order expired";
        if (stage === "payment_held") return "Paid. Waiting for the seller to ship";
        if (stage === "shipped") return "On its way to you";
        if (stage === "delivered") return "Delivered";
        if (stage === "released") return "Completed";
        if (stage === "disputed") return "Dispute open";
        if (stage === "refunded") return conversation?.cancelledBy === "seller" ? "Cancelled by the seller. Refunded" : "Refunded";
        return "";
    };

    const getStatusClass = () => {
        if (stage === "released") return styles.statusGreen;
        if (stage === "disputed" || stage === "expired") return styles.statusRed;
        if (stage === "refunded" || isCancelled) return styles.statusGrey;
        return styles.statusPurple;
    };

    const canRaiseDispute = stage === "shipped" || stage === "delivered";
    const canCancelDispute = isDisputed && dispute?.raisedBy === "buyer";
    const unpaidExpiresAt = conversation?.createdAt
        ? new Date(conversation.createdAt).getTime() + UNPAID_EXPIRY_HOURS * 60 * 60 * 1000
        : null;

    // ── payment details (from the latest payment message) ──
    const paymentMessages = messages.filter(
        (m) => m.sender === "system" && (m.content || "").includes("💳 Payment Details")
    );
    const latestPaymentMsg = paymentMessages.length > 0 ? paymentMessages[paymentMessages.length - 1] : null;
    const paymentExpiresMs = conversation?.paymentExpiresAt ? new Date(conversation.paymentExpiresAt).getTime() : null;
    const paymentExpired = paymentExpiresMs !== null && now > paymentExpiresMs;

    // ── dispute chat messages (only what was said after the dispute started) ──
    const disputeStartMs = dispute?.raisedAt ? new Date(dispute.raisedAt).getTime() - 5000 : null;
    const disputeMessages = disputeStartMs === null
        ? []
        : messages.filter((m) => new Date(m.createdAt).getTime() >= disputeStartMs);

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

    const renderPaymentBlock = () => {
        if (!latestPaymentMsg || paymentExpired) {
            return (
                <div>
                    <p className={styles.cardText}>
                        {latestPaymentMsg
                            ? "Your payment details have expired. Do not transfer to the old account."
                            : "We could not find your payment details."}
                    </p>
                    <button
                        className={styles.primaryBtn}
                        onClick={handleRefreshPayment}
                        disabled={refreshingPayment}
                    >
                        {refreshingPayment ? "Getting new details..." : "Get new payment details"}
                    </button>
                </div>
            );
        }

        const pay = parsePayment(latestPaymentMsg.content || "");
        const hostedUrl =
            conversation?.checkoutHostedUrl && conversation.checkoutHostedUrl.startsWith("https://")
                ? conversation.checkoutHostedUrl
                : "";

        return (
            <div className={styles.payBlock}>
                <div className={styles.amountBox}>
                    {pay.fee ? (
                        <>
                            <div className={styles.amountRow}>
                                <span>Order total</span>
                                <span>₦{pay.orderTotal}</span>
                            </div>
                            <div className={styles.amountRow}>
                                <span>Payment fee (not refundable)</span>
                                <span>₦{pay.fee}</span>
                            </div>
                        </>
                    ) : null}
                    <div className={`${styles.amountRow} ${styles.amountTotal}`}>
                        <span>You pay</span>
                        <span>₦{pay.amount}</span>
                    </div>
                </div>

                {pay.fee ? (
                    <p className={styles.feeNotice}>
                        The payment fee is charged by our payment partner when you pay. It is not refundable, even if the order is cancelled or refunded. The rest of your money is held safely until you confirm delivery.
                    </p>
                ) : null}

                {hostedUrl ? (
                    <div className={styles.escrowBlock}>
                        <div className={styles.escrowPanel}>
                            <a className={styles.escrowButtonLink} href={hostedUrl} target="_blank" rel="noreferrer">
                                <img
                                    src={`${ESCROWPAY_BUTTON_BASE}/pay-with-escrowpay-lime@2x.png`}
                                    srcSet={`${ESCROWPAY_BUTTON_BASE}/pay-with-escrowpay-lime@1x.png 1x, ${ESCROWPAY_BUTTON_BASE}/pay-with-escrowpay-lime@2x.png 2x, ${ESCROWPAY_BUTTON_BASE}/pay-with-escrowpay-lime@3x.png 3x`}
                                    alt="Pay with EscrowPay"
                                    height="44"
                                />
                            </a>
                        </div>
                        <p className={styles.fundsWording}>{FUNDS_WORDING}</p>
                    </div>
                ) : (
                    <p className={styles.fundsWording}>{FUNDS_WORDING}</p>
                )}

                <Link to="/refundrules" className={styles.rulesLink}>
                    How refunds and disputes work
                </Link>
                <Link to="/privacypolicy" className={styles.rulesLink}>
                    How we use your data
                </Link>

                <details className={styles.transferBox} open={!hostedUrl}>
                    <summary className={styles.transferSummary}>See the EscrowPay account details to transfer to</summary>

                    <div className={styles.transferRow}>
                        <span className={styles.transferLabel}>Bank</span>
                        <span className={styles.transferValue}>{pay.bank}</span>
                    </div>
                    <div className={styles.transferRow}>
                        <span className={styles.transferLabel}>Account name</span>
                        <span className={styles.transferValue}>{pay.accountName}</span>
                    </div>
                    <div className={styles.transferRow}>
                        <span className={styles.transferLabel}>Account number</span>
                        <span className={styles.transferValue}>{pay.accountNumber}</span>
                        {pay.accountNumber ? (
                            <button className={styles.copySmall} onClick={() => handleCopyAccountNumber(pay.accountNumber)}>
                                {copied ? "Copied" : "Copy"}
                            </button>
                        ) : null}
                    </div>

                    <p className={styles.noteText}>
                        Transfer exactly ₦{pay.amount}. A different amount will not be accepted.
                        {paymentExpiresMs ? ` These details work until ${formatTime(paymentExpiresMs)}.` : ""}
                    </p>
                </details>
            </div>
        );
    };

    const renderPlacedCard = () => {
        const identityDone = buyerVerified || hasPayment;

        return (
            <div className={styles.card}>
                <p className={styles.cardTitle}>Complete your order</p>

                <div className={styles.checkRow}>
                    <span className={identityDone ? styles.checkDone : styles.checkTodo}>{identityDone ? "✓" : "1"}</span>
                    <span className={styles.checkText}>Verify your identity</span>
                </div>
                <div className={styles.checkRow}>
                    <span className={hasPayment ? styles.checkDone : styles.checkTodo}>{hasPayment ? "✓" : "2"}</span>
                    <span className={styles.checkText}>Pay with EscrowPay</span>
                </div>

                {hasPayment ? null : (
                    <p className={styles.noteText}>
                        A payment fee, charged by our payment partner, is added when you pay. It is not refundable.
                    </p>
                )}

                {hasPayment ? renderPaymentBlock() : null}

                {!hasPayment && buyerVerified && sessionTrusted ? (
                    <div>
                        <p className={styles.cardText}>Your identity is verified on this device. Continue to get your payment details.</p>
                        <button
                            className={styles.primaryBtn}
                            onClick={handleContinuePayment}
                            disabled={confirmLoading}
                        >
                            {confirmLoading ? "Getting payment details..." : "Continue to payment"}
                        </button>
                    </div>
                ) : null}

                {!hasPayment && buyerVerified && !sessionTrusted ? (
                    <div>
                        <p className={styles.cardText}>
                            You have been verified before. To keep your account safe, we need to confirm this is you. We will email you a link.
                        </p>
                        {confirmSent ? (
                            <p className={styles.successText}>Link sent. Open it from your email and you will come back here.</p>
                        ) : null}
                        <button
                            className={styles.primaryBtn}
                            onClick={handleRequestConfirmLink}
                            disabled={confirmLoading}
                        >
                            {confirmLoading ? "Sending..." : confirmSent ? "Send the link again" : "Email me a link"}
                        </button>
                    </div>
                ) : null}

                {!hasPayment && !buyerVerified ? (
                    <div className={styles.verifyForm}>
                        <p className={styles.cardText}>
                            We check your identity once, so your money and the seller are protected.
                        </p>
                        <input
                            type="text"
                            inputMode="numeric"
                            className={styles.verifyInput}
                            placeholder="Enter your 11-digit NIN"
                            autoComplete="off"
                            value={ninValue}
                            onChange={(e) => setNinValue(e.target.value.replace(/\D/g, ""))}
                            maxLength={11}
                        />
                        <p className={styles.verifyLabel}>Date of birth (as on your NIN record)</p>
                        <input
                            type="date"
                            className={styles.verifyInput}
                            value={dobValue}
                            onChange={(e) => setDobValue(e.target.value)}
                            max={new Date().toISOString().split("T")[0]}
                        />
                        <label className={styles.verifyConsentRow}>
                            <input
                                type="checkbox"
                                checked={consentChecked}
                                onChange={(e) => setConsentChecked(e.target.checked)}
                            />
                            <span>I agree that EscrowPay, a third party, verifies my identity, and that my payment is held by a licensed bank.</span>
                        </label>
                        <button
                            className={styles.primaryBtn}
                            onClick={handleVerifySubmit}
                            disabled={verifySubmitting}
                        >
                            {verifySubmitting ? "Verifying..." : "Verify and continue"}
                        </button>
                    </div>
                ) : null}

                <p className={styles.noteText}>
                    {unpaidExpiresAt
                        ? `Unpaid orders are cancelled automatically at ${formatDateTime(unpaidExpiresAt)}.`
                        : "Unpaid orders are cancelled automatically after 24 hours."}
                </p>
            </div>
        );
    };

    const renderActionCard = () => {
        if (stage === "awaiting_payment") {
            return renderPlacedCard();
        }

        if (stage === "expired") {
            return (
                <div className={styles.card}>
                    <p className={styles.cardTitle}>This order has expired</p>
                    <p className={styles.cardText}>It was not paid within {UNPAID_EXPIRY_HOURS} hours, so it was cancelled. You were not charged. You can place the order again.</p>
                    <button className={styles.primaryBtn} onClick={() => navigate(`/${slug}`)}>
                        Back to the store
                    </button>
                </div>
            );
        }

        if (isCancelled) {
            return (
                <div className={styles.card}>
                    <p className={styles.cardTitle}>Order cancelled</p>
                    <p className={styles.cardText}>
                        {conversation?.cancelReason ? `The seller cancelled this order. Reason: ${conversation.cancelReason}. ` : "The seller cancelled this order. "}
                        You get your money back, except the payment fee, which cannot be returned.
                    </p>
                </div>
            );
        }

        if (stage === "payment_held") {
            return (
                <div className={styles.card}>
                    <p className={styles.cardTitle}>Payment received</p>
                    <p className={styles.cardText}>
                        Your money is held safely. The seller has been told to prepare your order.
                        {conversation?.shipDeadlineAt
                            ? ` They must ship by ${formatDateTime(conversation.shipDeadlineAt)}. If they do not, you are refunded automatically.`
                            : ""}
                    </p>
                </div>
            );
        }

        if (stage === "shipped") {
            return (
                <div className={styles.card}>
                    <p className={styles.cardTitle}>Your order is on its way</p>

                    {riderPhone ? (
                        <div className={styles.riderBox}>
                            <p className={styles.smallLabel}>Delivery person</p>
                            <p className={styles.riderName}>{riderName || "Your delivery person"}</p>
                            <a className={styles.callBtn} href={`tel:+${riderPhone}`}>
                                Call +{riderPhone}
                            </a>
                        </div>
                    ) : null}

                    {conversation?.deliveryPin ? (
                        <div className={styles.pinBox}>
                            <p className={styles.smallLabel}>Your parcel code</p>
                            <p className={styles.pinValue}>{conversation.deliveryPin}</p>
                            <p className={styles.noteText}>
                                When your parcel arrives, check that this code is written on it. Tap Confirm delivery only after you are holding your parcel.
                            </p>
                        </div>
                    ) : null}

                    <button className={styles.primaryBtn} onClick={() => setShowPinModal(true)}>
                        Confirm delivery
                    </button>
                </div>
            );
        }

        if (stage === "delivered") {
            return (
                <div className={styles.card}>
                    <p className={styles.cardTitle}>Delivered</p>
                    <p className={styles.cardText}>
                        {conversation?.autoReleaseAt
                            ? `If everything is fine, you do not need to do anything. The seller is paid automatically at ${formatDateTime(conversation.autoReleaseAt)}. If something is wrong, raise a dispute before then.`
                            : "If everything is fine, you do not need to do anything. If something is wrong, raise a dispute before the window closes."}
                    </p>
                </div>
            );
        }

        if (stage === "released") {
            return (
                <>
                    <div className={styles.card}>
                        <p className={styles.cardTitle}>Order completed</p>
                        <p className={styles.cardText}>The seller has been paid. Thank you for shopping on {storeName}.</p>
                    </div>
                    <OrderReviewCard conversationId={conversationId} sessionId={sessionId} />
                </>
            );
        }

        if (stage === "refunded") {
            return (
                <div className={styles.card}>
                    <p className={styles.cardTitle}>Refund</p>
                    <p className={styles.cardText}>
                        {conversation?.cancelReason
                            ? `Reason: ${conversation.cancelReason}. `
                            : ""}
                        Your money is being returned to you. It can take a little time to show in your account.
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
                    {DISPUTE_CATEGORY_LABELS[dispute.category] || "Dispute"} · opened {formatDateTime(dispute.raisedAt)}
                </p>
                <p className={styles.cardText}>{dispute.reason}</p>

                {isDisputed ? (
                    <p className={styles.noteText}>
                        Your payment stays on hold. You, the seller and MoonStore support can all write below. Please be polite and add photos if they help.
                    </p>
                ) : null}

                {!isDisputed && dispute.resolvedAt ? (
                    <p className={styles.noteText}>
                        {dispute.resolution === "refunded_to_buyer"
                            ? "Resolved: refunded to you."
                            : dispute.resolution === "released_to_seller"
                                ? "Resolved: paid to the seller."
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
                                    <IoAttachOutline />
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
                                <IoSend />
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
                <button className={styles.backBtn} onClick={() => navigate(`/${slug}/orders`)} aria-label="Back to your orders">
                    <IoArrowBack />
                </button>
                <span className={styles.storeName}>{storeName}</span>
                <div className={styles.headerActions}>
                    {stage === "released" || stage === "delivered" ? (
                        <a
                            href={`https://wa.me/2349126664419?text=${encodeURIComponent("Feedback on my MoonStore order: ")}`}
                            target="_blank"
                            rel="noreferrer"
                            className={styles.feedbackBtn}
                        >
                            Feedback
                        </a>
                    ) : null}
                    <button className={styles.reportBtn} onClick={() => setShowReportModal(true)}>
                        Report
                    </button>
                </div>
            </div>

            <div className={styles.content}>
                <PushPrompt role="buyer" orders={[{ conversationId, sessionId }]} />

                <div className={styles.card}>
                    <div className={styles.orderTop}>
                        <div>
                            <p className={styles.orderNumber}>Order #{orderNumber}</p>
                            <p className={styles.orderMeta}>
                                {storeName} · placed {formatDate(conversation?.createdAt)}
                            </p>
                        </div>
                        <span className={`${styles.statusPill} ${getStatusClass()}`}>{getStatusLine()}</span>
                    </div>

                    {renderTracker()}
                </div>

                {renderActionCard()}

                {canRaiseDispute ? (
                    <button className={styles.dangerBtn} onClick={() => setShowDisputeModal(true)}>
                        Something is wrong? Raise a dispute
                    </button>
                ) : null}

                {renderDisputeSection()}

                <div className={styles.card}>
                    <p className={styles.cardTitle}>Items</p>
                    {items.map((item, index) => (
                        <div key={`${item.productId || "item"}-${index}`} className={styles.itemRow}>
                            {item.image ? (
                                <img src={item.image} alt={item.name} className={styles.itemImg} />
                            ) : (
                                <span className={styles.itemImgEmpty}><IoBagHandleOutline /></span>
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
                    <p className={styles.cardTitle}>Order summary</p>
                    <div className={styles.summaryRow}>
                        <span>Items</span>
                        <span>{formatMoney(itemsTotal)}</span>
                    </div>
                    <div className={styles.summaryRow}>
                        <span>Delivery{zone?.label ? ` (${zone.label})` : ""}</span>
                        <span>{formatMoney(deliveryFee)}</span>
                    </div>
                    <div className={`${styles.summaryRow} ${styles.summaryTotal}`}>
                        <span>Total</span>
                        <span>{formatMoney(orderTotal)}</span>
                    </div>
                </div>

                <div className={styles.card}>
                    <p className={styles.cardTitle}>Delivery details</p>
                    <p className={styles.detailText}>{conversation?.buyerName}</p>
                    <p className={styles.detailText}>
                        {[conversation?.deliveryAddress, conversation?.deliveryCity].filter(Boolean).join(", ")}
                    </p>
                    <p className={styles.detailText}>{conversation?.deliveryPhone}</p>
                    {zone?.estimatedDays ? (
                        <p className={styles.noteText}>Usually arrives within {zone.estimatedDays} day(s) after shipping.</p>
                    ) : null}
                </div>

                <div className={styles.helpBox}>
                    <p className={styles.noteText}>{FUNDS_WORDING_SHORT}</p>
                    <Link to="/refundrules" className={styles.rulesLink}>
                        How refunds and disputes work
                    </Link>
                    <Link to="/privacypolicy" className={styles.rulesLink}>
                        How we use your data
                    </Link>
                    <a
                        href="https://wa.me/2349126664419"
                        target="_blank"
                        rel="noreferrer"
                        className={styles.rulesLink}
                    >
                        Need help? Chat with MoonStore support
                    </a>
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

            {showDisputeModal ? (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <h3>Raise a dispute</h3>
                        <p>Your payment stays on hold while we review.</p>

                        <p className={styles.fieldLabel}>What went wrong?</p>
                        <select
                            className={styles.selectInput}
                            value={disputeCategory}
                            onChange={(e) => setDisputeCategory(e.target.value)}
                        >
                            <option value="">Choose one</option>
                            <option value="not_received">I have not received my order</option>
                            <option value="wrong_item">I received the wrong item</option>
                            <option value="damaged">My item arrived damaged</option>
                            <option value="not_as_described">The item is not as described</option>
                            <option value="other">Something else</option>
                        </select>

                        {disputeCategory === "not_received" ? (
                            <div className={styles.questionBox}>
                                <p className={styles.fieldLabel}>Did the delivery person call you?</p>
                                <select
                                    className={styles.selectInput}
                                    value={riderCalledAnswer}
                                    onChange={(e) => setRiderCalledAnswer(e.target.value)}
                                >
                                    <option value="">Choose one</option>
                                    <option value="yes">Yes</option>
                                    <option value="no">No</option>
                                    <option value="not_sure">Not sure</option>
                                </select>

                                <p className={styles.fieldLabel}>Did anyone else receive a parcel for you?</p>
                                <select
                                    className={styles.selectInput}
                                    value={someoneElseAnswer}
                                    onChange={(e) => setSomeoneElseAnswer(e.target.value)}
                                >
                                    <option value="">Choose one</option>
                                    <option value="yes">Yes</option>
                                    <option value="no">No</option>
                                    <option value="not_sure">Not sure</option>
                                </select>

                                <p className={styles.fieldLabel}>What address were you expecting it at?</p>
                                <input
                                    type="text"
                                    className={styles.textInput}
                                    value={addressAnswer}
                                    maxLength={200}
                                    onChange={(e) => setAddressAnswer(e.target.value)}
                                    placeholder="Street, area, city"
                                />
                            </div>
                        ) : null}

                        <textarea
                            className={styles.reportInput}
                            value={disputeReason}
                            onChange={(e) => setDisputeReason(e.target.value)}
                            placeholder="Describe the issue. You can send photos in the chat after you submit."
                            rows={4}
                        />

                        <div className={styles.modalActions}>
                            <button
                                className={styles.cancelBtn}
                                onClick={() => {
                                    setShowDisputeModal(false);
                                    resetDisputeForm();
                                }}
                            >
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

            {showReportModal ? (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <h3>Report seller</h3>
                        <p>Describe the issue below. Our team will review this order.</p>
                        <input
                            type="tel"
                            className={styles.textInput}
                            placeholder="Your WhatsApp / phone number"
                            value={buyerPhone}
                            onChange={(e) => setBuyerPhone(e.target.value)}
                        />
                        <textarea
                            className={styles.reportInput}
                            value={reportReason}
                            onChange={(e) => setReportReason(e.target.value)}
                            placeholder="Describe what happened..."
                            rows={4}
                        />
                        <div className={styles.modalActions}>
                            <button className={styles.cancelBtn} onClick={() => setShowReportModal(false)}>
                                Cancel
                            </button>
                            <button
                                className={styles.submitBtn}
                                onClick={handleReport}
                                disabled={reportSending || !reportReason.trim() || !buyerPhone.trim()}
                            >
                                {reportSending ? "Sending..." : "Submit report"}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

            {showPinModal ? (
                <div className={styles.modalOverlay}>
                    <div className={styles.modal}>
                        <h3>Confirm delivery</h3>
                        <p>Enter the 4-digit parcel code from this page to confirm you are holding your parcel.</p>
                        <input
                            type="text"
                            inputMode="numeric"
                            className={styles.textInput}
                            placeholder="Enter code"
                            value={pinInput}
                            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                            maxLength={4}
                        />
                        <div className={styles.modalActions}>
                            <button
                                className={styles.cancelBtn}
                                onClick={() => {
                                    setShowPinModal(false);
                                    setPinInput("");
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                className={styles.okBtn}
                                onClick={handleConfirmDelivery}
                                disabled={pinSubmitting}
                            >
                                {pinSubmitting ? "Confirming..." : "Confirm"}
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}

            {fullscreenImage ? (
                <div className={styles.fullscreenOverlay} onClick={() => setFullscreenImage(null)}>
                    <button className={styles.fullscreenClose} onClick={() => setFullscreenImage(null)}>
                        ✕
                    </button>
                    <img src={fullscreenImage} alt="fullscreen" className={styles.fullscreenImg} />
                </div>
            ) : null}
        </div>
    );
};

export default BuyerChatPage;