const PushSubscription = require("../models/PushSubscription");
const Conversation = require("../models/Conversation");
const { isAllowedEndpoint } = require("../utils/push");

const MAX_SELLER_DEVICES = 10;
const MAX_BUYER_DEVICES = 5;

// reads the subscription the browser sends and returns only the three fields we keep
const readSubscription = (body) => {
    const sub = body && body.subscription;
    if (!sub || !isAllowedEndpoint(sub.endpoint)) return null;

    const keys = sub.keys || {};
    if (typeof keys.p256dh !== "string" || typeof keys.auth !== "string") return null;
    if (keys.p256dh.length > 200 || keys.auth.length > 100) return null;

    return { endpoint: sub.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
};

// removes the oldest devices so one account can never fill the database
const trimDevices = async (filter, max) => {
    const count = await PushSubscription.countDocuments(filter);
    if (count < max) return;

    const oldest = await PushSubscription.find(filter).sort({ createdAt: 1 }).limit(count - max + 1).select("_id");
    await PushSubscription.deleteMany({ _id: { $in: oldest.map((row) => row._id) } });
};

// GET /api/push/public-key
const getPublicKey = (req, res) => {
    if (!process.env.VAPID_PUBLIC_KEY) {
        return res.status(503).json({ error: "Notifications are not available right now" });
    }

    res.json({ key: process.env.VAPID_PUBLIC_KEY });
};

// POST /api/push/seller/subscribe
const subscribeSeller = async (req, res) => {
    try {
        const sub = readSubscription(req.body);
        if (!sub) return res.status(400).json({ error: "That notification setup is not valid" });

        const existing = await PushSubscription.findOne({ endpoint: sub.endpoint }).select("_id");
        if (!existing) await trimDevices({ role: "seller", sellerId: req.seller._id }, MAX_SELLER_DEVICES);

        // one phone belongs to one seller: logging in as someone else on it moves the phone to them
        await PushSubscription.findOneAndUpdate(
            { endpoint: sub.endpoint },
            { $set: { role: "seller", sellerId: req.seller._id, conversationId: null, keys: sub.keys, createdAt: new Date() } },
            { upsert: true }
        );

        res.json({ saved: true });
    } catch (err) {
        console.error("subscribeSeller error:", err.message);
        res.status(500).json({ error: "Could not turn on notifications" });
    }
};

// POST /api/push/seller/unsubscribe
const unsubscribeSeller = async (req, res) => {
    try {
        const endpoint = req.body && req.body.endpoint;
        if (typeof endpoint !== "string") return res.status(400).json({ error: "Missing notification setup" });

        await PushSubscription.deleteOne({ endpoint, sellerId: req.seller._id });
        res.json({ removed: true });
    } catch (err) {
        console.error("unsubscribeSeller error:", err.message);
        res.status(500).json({ error: "Could not turn off notifications" });
    }
};

// POST /api/push/buyer/:conversationId/subscribe
// the buyer proves it is their order with the same session id the chat uses
const subscribeBuyer = async (req, res) => {
    try {
        const { conversationId } = req.params;
        const sessionId = req.headers["x-session-id"];

        const sub = readSubscription(req.body);
        if (!sub) return res.status(400).json({ error: "That notification setup is not valid" });

        const conversation = await Conversation.findById(conversationId).select("buyerSessionId");
        if (!conversation || typeof sessionId !== "string" || conversation.buyerSessionId !== sessionId) {
            return res.status(403).json({ error: "Access denied" });
        }

        const existing = await PushSubscription.findOne({ endpoint: sub.endpoint }).select("_id");
        if (!existing) await trimDevices({ role: "buyer", conversationId: conversation._id }, MAX_BUYER_DEVICES);

        await PushSubscription.findOneAndUpdate(
            { endpoint: sub.endpoint },
            { $set: { role: "buyer", conversationId: conversation._id, sellerId: null, keys: sub.keys, createdAt: new Date() } },
            { upsert: true }
        );

        res.json({ saved: true });
    } catch (err) {
        console.error("subscribeBuyer error:", err.message);
        res.status(500).json({ error: "Could not turn on notifications" });
    }
};

module.exports = { getPublicKey, subscribeSeller, unsubscribeSeller, subscribeBuyer };