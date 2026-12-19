const crypto = require("crypto");
const Seller = require("../models/Seller");
const Buyer = require("../models/Buyer");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const Analytics = require("../models/Analytics");
const PrivacyRequest = require("../models/PrivacyRequest");
const DataAccessLog = require("../models/DataAccessLog");
const PushSubscription = require("../models/PushSubscription");
const { resend, escapeHtml } = require("../utils/mailer");
const { verifyAdmin } = require("./adminController");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REQUEST_TYPES = ["access", "delete", "correct", "stop_marketing", "other"];
const REQUEST_ROLES = ["buyer", "seller", "other"];
const STATUSES = ["new", "in_progress", "done"];

// who receives data, in plain words. The same list goes into every export
const WHO_RECEIVES = [
    "The seller you ordered from (name, phone, delivery address) so they can deliver",
    "EscrowPay and Rubies Microfinance Bank (payment and verification)",
    "Resend (sends our emails)",
    "MongoDB Atlas (database), Railway (server) and Vercel (website hosting)",
    "Cloudinary (store and product images)",
    "Google, Apple or Mozilla push services (an anonymous notification address, no personal details)",
];

// a short fingerprint so the log never holds an email
const fingerprint = (email) => crypto.createHash("sha256").update(email).digest("hex").slice(0, 16);

const logAccess = async (action, subjectRef) => {
    try {
        await DataAccessLog.create({ action, subjectRef });
    } catch (err) {
        console.error("Data access log error:", err.message);
    }
};

const sendServerError = (res, err, where) => {
    console.error(`${where} error:`, err.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
};

const readEmail = (value) => {
    const email = typeof value === "string" ? value.trim().toLowerCase() : "";
    return email.length <= 120 && EMAIL_PATTERN.test(email) ? email : "";
};

// -----------------------------------
// PUBLIC: someone asks about their data
// POST /api/privacy/request
// -----------------------------------
const submitPrivacyRequest = async (req, res) => {
    try {
        const body = req.body || {};

        // a hidden field only bots fill in: pretend it worked
        if (body.website) return res.json({ message: "Request received" });

        const email = readEmail(body.email);
        if (!email) return res.status(400).json({ message: "Enter a valid email address" });

        const type = REQUEST_TYPES.includes(body.type) ? body.type : "access";
        const role = REQUEST_ROLES.includes(body.role) ? body.role : "buyer";
        const message = typeof body.message === "string" ? body.message.trim().slice(0, 1000) : "";

        const request = await PrivacyRequest.create({ email, role, type, message });

        // emails are best effort: the request is already saved
        try {
            if (process.env.ADMIN_EMAIL) {
                await resend.emails.send({
                    from: "MoonStore <noreply@moonstore.ng>",
                    to: process.env.ADMIN_EMAIL,
                    subject: "New privacy request",
                    html: `<p>A new privacy request is waiting in the admin dashboard.</p><p>Type: ${escapeHtml(type)}<br/>From: ${escapeHtml(role)}<br/>Reference: ${escapeHtml(String(request._id))}</p>`,
                });
            }

            await resend.emails.send({
                from: "MoonStore <noreply@moonstore.ng>",
                to: email,
                subject: "We received your privacy request",
                html: `<p>Hello,</p><p>We received your request about your personal data on MoonStore. We will reply to this email address.</p><p>Reference: ${escapeHtml(String(request._id))}</p><p>If you did not make this request, you can ignore this email.</p>`,
            });
        } catch (mailErr) {
            console.error("Privacy request email error:", mailErr.message);
        }

        res.status(201).json({ message: "Request received" });
    } catch (err) {
        sendServerError(res, err, "submitPrivacyRequest");
    }
};

// -----------------------------------
// ADMIN: list and update requests
// GET /api/admin/privacy-requests
// PUT /api/admin/privacy-requests/:id
// -----------------------------------
const listPrivacyRequests = async (req, res) => {
    try {
        if (!verifyAdmin(req, res)) return;

        const requests = await PrivacyRequest.find().sort({ createdAt: -1 }).limit(200).lean();
        res.json({ requests });
    } catch (err) {
        sendServerError(res, err, "listPrivacyRequests");
    }
};

const updatePrivacyRequest = async (req, res) => {
    try {
        if (!verifyAdmin(req, res)) return;

        const { status, note } = req.body || {};
        if (!STATUSES.includes(status)) return res.status(400).json({ message: "Choose a valid status" });

        const update = {
            status,
            note: typeof note === "string" ? note.trim().slice(0, 500) : "",
            handledAt: status === "done" ? new Date() : null,
        };

        const request = await PrivacyRequest.findByIdAndUpdate(req.params.id, update, { new: true });
        if (!request) return res.status(404).json({ message: "Request not found" });

        res.json({ request });
    } catch (err) {
        sendServerError(res, err, "updatePrivacyRequest");
    }
};

// -----------------------------------
// what we hold about a seller. Used by the seller's own "My data" and by the admin export.
// The password, reset codes and login tokens are never included
// -----------------------------------
const buildSellerExport = async (seller) => {
    const [orderCount, visitCount, clickCount] = await Promise.all([
        Conversation.countDocuments({ sellerId: seller._id }),
        Analytics.countDocuments({ sellerId: seller._id, type: "store_visit" }),
        Analytics.countDocuments({ sellerId: seller._id, type: "product_click" }),
    ]);

    return {
        exportedAt: new Date().toISOString(),
        account: {
            businessName: seller.businessName,
            email: seller.email,
            storeLink: `moonstore.ng/${seller.slug}`,
            whatsappNumber: seller.whatsappNumber,
            phoneNumber: seller.phoneNumber,
            address: seller.address,
            tagline: seller.tagline,
            howYouHeardAboutUs: seller.howHeardAboutUs === "Other" ? seller.howHeardAboutUsOther || "Other" : seller.howHeardAboutUs,
            createdAt: seller.createdAt,
            storeActive: seller.isActive,
            weeklyReportEmail: seller.weeklyReportEmail,
        },
        deliveryOptions: seller.deliveryOptions,
        bank: {
            accountName: seller.bankDetails ? seller.bankDetails.accountName : "",
            bankName: seller.bankDetails ? seller.bankDetails.bankName : "",
            accountNumberEndsWith: seller.bankDetails ? seller.bankDetails.accountNumberLast4 : "",
        },
        identity: {
            verified: !!seller.subaccountVerified,
            note: "Your NIN is sent securely to EscrowPay and is never stored by MoonStore.",
        },
        activity: {
            orders: orderCount,
            storeVisits: visitCount,
            productClicks: clickCount,
            buyerEmailsSavedByYourStore: Array.isArray(seller.buyerEmails) ? seller.buyerEmails.length : 0,
            disputesAgainstYou: seller.disputesAgainst,
            ordersYouCancelled: seller.cancellations,
        },
        whoReceivesData: WHO_RECEIVES,
    };
};

// -----------------------------------
// SELLER: download my own data
// GET /api/privacy/my-data   (login required)
// -----------------------------------
const getMyData = async (req, res) => {
    try {
        const seller = await Seller.findById(req.seller._id).lean();
        if (!seller) return res.status(404).json({ message: "Account not found" });

        res.json(await buildSellerExport(seller));
    } catch (err) {
        sendServerError(res, err, "getMyData");
    }
};

// -----------------------------------
// what we hold about a buyer. Login sessions and other security codes are never included
// -----------------------------------
const buildBuyerExport = async (email) => {
    const [buyer, conversations, sellersWithEmail] = await Promise.all([
        Buyer.findOne({ email }).lean(),
        Conversation.find({ buyerEmail: email }).sort({ createdAt: -1 }).lean(),
        Seller.find({ buyerEmails: email }).select("businessName slug").lean(),
    ]);

    if (!buyer && conversations.length === 0 && sellersWithEmail.length === 0) return null;

    const ids = conversations.map((conversation) => conversation._id);
    const messages = ids.length > 0 ? await Message.find({ conversationId: { $in: ids }, sender: "buyer" }).sort({ createdAt: 1 }).lean() : [];

    const messagesByOrder = {};
    messages.forEach((message) => {
        const key = String(message.conversationId);
        if (!messagesByOrder[key]) messagesByOrder[key] = [];
        messagesByOrder[key].push({ sentAt: message.createdAt, text: message.content });
    });

    const sellerIds = Array.from(new Set(conversations.map((conversation) => String(conversation.sellerId))));
    const sellers = sellerIds.length > 0 ? await Seller.find({ _id: { $in: sellerIds } }).select("businessName").lean() : [];
    const sellerName = {};
    sellers.forEach((seller) => {
        sellerName[String(seller._id)] = seller.businessName;
    });

    return {
        exportedAt: new Date().toISOString(),
        email,
        account: buyer
            ? {
                  createdAt: buyer.createdAt,
                  identityVerified: buyer.identityVerificationStatus === "verified",
                  disputesRaised: buyer.disputesRaised,
              }
            : null,
        orders: conversations.map((conversation) => ({
            orderedAt: conversation.createdAt,
            store: sellerName[String(conversation.sellerId)] || "",
            items: (conversation.orderedProductSnapshot || []).map((item) => ({ name: item.name, price: item.price, quantity: item.quantity })),
            amount: conversation.amount,
            paymentStatus: conversation.escrowStatus,
            orderStage: conversation.orderStage,
            name: conversation.buyerName,
            phone: conversation.buyerPhone,
            deliveryPhone: conversation.deliveryPhone,
            deliveryAddress: conversation.deliveryAddress,
            deliveryCity: conversation.deliveryCity,
            yourMessages: messagesByOrder[String(conversation._id)] || [],
        })),
        storesThatSavedYourEmail: sellersWithEmail.map((seller) => seller.businessName),
        whoReceivesData: WHO_RECEIVES,
    };
};

// -----------------------------------
// ADMIN: export one person's data
// POST /api/admin/privacy/export   body: { type: "buyer" | "seller", email }
// -----------------------------------
const exportData = async (req, res) => {
    try {
        if (!verifyAdmin(req, res)) return;

        const email = readEmail(req.body && req.body.email);
        if (!email) return res.status(400).json({ message: "Enter a valid email address" });

        if (req.body.type === "seller") {
            const seller = await Seller.findOne({ email }).lean();
            if (!seller) return res.status(404).json({ message: "No seller found with that email" });

            await logAccess("export_seller", String(seller._id));
            return res.json(await buildSellerExport(seller));
        }

        const data = await buildBuyerExport(email);
        if (!data) return res.status(404).json({ message: "No data found for that email" });

        await logAccess("export_buyer", fingerprint(email));
        res.json(data);
    } catch (err) {
        sendServerError(res, err, "exportData");
    }
};

// -----------------------------------
// ADMIN: remove a buyer's personal details
// POST /api/admin/privacy/anonymise-buyer   body: { email }
// Payment and dispute records stay, with the personal details cleared
// -----------------------------------
const anonymiseBuyer = async (req, res) => {
    try {
        if (!verifyAdmin(req, res)) return;

        const email = readEmail(req.body && req.body.email);
        if (!email) return res.status(400).json({ message: "Enter a valid email address" });

        // money still held or a dispute still open: wait until it is finished
        const open = await Conversation.countDocuments({ buyerEmail: email, escrowStatus: { $in: ["held", "disputed"] } });
        if (open > 0) {
            return res.status(409).json({ message: "This buyer has an order with money still held or a dispute open. Try again when it is finished." });
        }

        // a blocked buyer is kept on file, so the block cannot be dodged by deleting the account
        const buyer = await Buyer.findOne({ email }).select("permanentlyBlocked orderBlockedUntil");
        const blocked = buyer && (buyer.permanentlyBlocked || (buyer.orderBlockedUntil && buyer.orderBlockedUntil > new Date()));
        if (blocked) {
            return res.status(409).json({ message: "This buyer is blocked. Get legal advice before removing the record." });
        }

        const conversations = await Conversation.find({ buyerEmail: email }).select("_id");
        const ids = conversations.map((conversation) => conversation._id);

        if (ids.length > 0) {
            await Conversation.updateMany(
                { _id: { $in: ids } },
                {
                    $set: {
                        buyerName: "Deleted buyer",
                        buyerEmail: "",
                        buyerPhone: "",
                        deliveryPhone: "",
                        deliveryAddress: "",
                        deliveryCity: "",
                    },
                }
            );

            await Message.updateMany({ conversationId: { $in: ids }, sender: "buyer" }, { $set: { content: "[Removed at the buyer's request]" } });
            await PushSubscription.updateMany({ conversationIds: { $in: ids } }, { $pull: { conversationIds: { $in: ids } } });
            await PushSubscription.deleteMany({ sellerIds: { $size: 0 }, conversationIds: { $size: 0 } });
        }

        await Seller.updateMany({ buyerEmails: email }, { $pull: { buyerEmails: email } });
        await Buyer.deleteOne({ email });

        await logAccess("anonymise_buyer", fingerprint(email));
        res.json({ message: "Buyer details removed", orders: ids.length });
    } catch (err) {
        sendServerError(res, err, "anonymiseBuyer");
    }
};

module.exports = {
    submitPrivacyRequest,
    listPrivacyRequests,
    updatePrivacyRequest,
    getMyData,
    exportData,
    anonymiseBuyer,
};