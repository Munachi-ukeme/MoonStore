const PushSubscription = require("../models/PushSubscription");
const Conversation = require("../models/Conversation");
const { isAllowedEndpoint } = require("../utils/push");

const MAX_SELLER_DEVICES = 10;
const MAX_SELLERS_PER_PHONE = 5;
const MAX_ORDERS_PER_REQUEST = 30;
const MAX_ORDERS_PER_PHONE = 100;
const OBJECT_ID = /^[a-f0-9]{24}$/;

// reads the subscription the browser sends and returns only the fields we keep
const readSubscription = (body) => {
    const sub = body && body.subscription;
    if (!sub || !isAllowedEndpoint(sub.endpoint)) return null;

    const keys = sub.keys || {};
    if (typeof keys.p256dh !== "string" || typeof keys.auth !== "string") return null;
    if (keys.p256dh.length > 200 || keys.auth.length > 100) return null;

    return { endpoint: sub.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
};

// GET /api/push/public-key
const getPublicKey = (req, res) => {
    if (!process.env.VAPID_PUBLIC_KEY) {
        return res.status(503).json({ error: "Notifications are not available right now" });
    }

    res.json({ key: process.env.VAPID_PUBLIC_KEY });
};

// POST /api/push/seller/subscribe
// the phone is added to this seller. Other sellers on the same phone keep their alerts too,
// and logging out never removes the phone
const subscribeSeller = async (req, res) => {
    try {
        const sub = readSubscription(req.body);
        if (!sub) return res.status(400).json({ error: "That notification setup is not valid" });

        const sellerId = req.seller._id;
        const known = await PushSubscription.exists({ endpoint: sub.endpoint, sellerIds: sellerId });

        // one account can never fill the database with phones: the oldest ones are dropped first
        if (!known) {
            const count = await PushSubscription.countDocuments({ sellerIds: sellerId });
            if (count >= MAX_SELLER_DEVICES) {
                const oldest = await PushSubscription.find({ sellerIds: sellerId })
                    .sort({ createdAt: 1 })
                    .limit(count - MAX_SELLER_DEVICES + 1)
                    .select("_id");
                const oldIds = oldest.map((row) => row._id);

                await PushSubscription.updateMany({ _id: { $in: oldIds } }, { $pull: { sellerIds: sellerId } });
                await PushSubscription.deleteMany({ _id: { $in: oldIds }, sellerIds: { $size: 0 }, conversationIds: { $size: 0 } });
            }
        }

        // the seller goes to the end of the phone's list, which keeps the newest few when the list is full
        await PushSubscription.updateOne({ endpoint: sub.endpoint }, { $pull: { sellerIds: sellerId } });
        await PushSubscription.updateOne(
            { endpoint: sub.endpoint },
            {
                $set: { keys: sub.keys, createdAt: new Date() },
                $push: { sellerIds: { $each: [sellerId], $slice: -MAX_SELLERS_PER_PHONE } },
            },
            { upsert: true }
        );

        res.json({ saved: true });
    } catch (err) {
        console.error("subscribeSeller error:", err.message);
        res.status(500).json({ error: "Could not turn on notifications" });
    }
};

// POST /api/push/buyer/subscribe
// body: { subscription, orders: [{ conversationId, sessionId }] }
// each order is proven with the same session id the chat uses
const subscribeBuyer = async (req, res) => {
    try {
        const sub = readSubscription(req.body);
        if (!sub) return res.status(400).json({ error: "That notification setup is not valid" });

        const orders = req.body.orders;
        if (!Array.isArray(orders) || orders.length === 0 || orders.length > MAX_ORDERS_PER_REQUEST) {
            return res.status(400).json({ error: "Choose the orders to follow" });
        }

        const sessionByOrder = {};
        orders.forEach((order) => {
            if (
                order &&
                typeof order.conversationId === "string" &&
                OBJECT_ID.test(order.conversationId) &&
                typeof order.sessionId === "string" &&
                order.sessionId.length <= 100
            ) {
                sessionByOrder[order.conversationId] = order.sessionId;
            }
        });

        const ids = Object.keys(sessionByOrder);
        if (ids.length === 0) return res.status(400).json({ error: "Choose the orders to follow" });

        const found = await Conversation.find({ _id: { $in: ids } }).select("buyerSessionId");
        const allowed = found
            .filter((conversation) => sessionByOrder[String(conversation._id)] === conversation.buyerSessionId)
            .map((conversation) => String(conversation._id));

        if (allowed.length === 0) return res.status(403).json({ error: "Access denied" });

        let doc = await PushSubscription.findOne({ endpoint: sub.endpoint });
        if (!doc) doc = new PushSubscription({ endpoint: sub.endpoint, keys: sub.keys });

        doc.keys = sub.keys;
        doc.createdAt = new Date();

        const merged = Array.from(new Set([...doc.conversationIds.map(String), ...allowed])).slice(-MAX_ORDERS_PER_PHONE);
        doc.conversationIds = merged;

        await doc.save();

        res.json({ saved: true });
    } catch (err) {
        console.error("subscribeBuyer error:", err.message);
        res.status(500).json({ error: "Could not turn on notifications" });
    }
};

module.exports = { getPublicKey, subscribeSeller, subscribeBuyer };