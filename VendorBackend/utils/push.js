const webpush = require("web-push");
const PushSubscription = require("../models/PushSubscription");

let ready = false;

// the keys come from Railway variables. Without them, push is simply switched off
const setup = () => {
    if (ready) return true;

    const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
    if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return false;

    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    ready = true;
    return true;
};

// only the real push services of Chrome/Android, Firefox, Safari/iPhone and Edge are allowed.
// This stops anyone from making our server call a random address
const ALLOWED_HOSTS = /(^|\.)(googleapis\.com|mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;

const isAllowedEndpoint = (endpoint) => {
    if (typeof endpoint !== "string" || endpoint.length > 1000) return false;

    try {
        const url = new URL(endpoint);
        return url.protocol === "https:" && ALLOWED_HOSTS.test(url.hostname);
    } catch (err) {
        return false;
    }
};

// notification text shows on a locked screen, so it never holds names, amounts or addresses
const send = async (subscriptions, { title, body, url, tag }) => {
    if (!setup() || subscriptions.length === 0) return;

    // only paths inside MoonStore are allowed as the tap target
    const safeUrl = typeof url === "string" && url.startsWith("/") && !url.startsWith("//") ? url : "/";
    const payload = JSON.stringify({ title, body, url: safeUrl, tag: tag || "moonstore" });

    const results = await Promise.allSettled(
        subscriptions.map((sub) =>
            webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, payload, {
                TTL: 24 * 60 * 60,
                urgency: "high",
            })
        )
    );

    // 404 and 410 mean the phone removed the subscription, so we forget it
    const gone = [];
    results.forEach((result, index) => {
        if (result.status === "rejected") {
            const code = result.reason && result.reason.statusCode;
            if (code === 404 || code === 410) gone.push(subscriptions[index].endpoint);
            else console.error("Push send error:", code || (result.reason && result.reason.message));
        }
    });

    if (gone.length > 0) await PushSubscription.deleteMany({ endpoint: { $in: gone } });
};

// never throws: a failed notification must never break an order
const pushToSeller = async (sellerId, message) => {
    try {
        if (!sellerId) return;
        const subs = await PushSubscription.find({ sellerIds: sellerId });
        await send(subs, message);
    } catch (err) {
        console.error("pushToSeller failed:", err.message);
    }
};

const pushToBuyer = async (conversationId, message) => {
    try {
        if (!conversationId) return;
        const subs = await PushSubscription.find({ conversationIds: conversationId });
        await send(subs, message);
    } catch (err) {
        console.error("pushToBuyer failed:", err.message);
    }
};

// used when a store is deleted: its phones stop getting its alerts (never throws)
const forgetSeller = async (sellerId) => {
    try {
        if (!sellerId) return;
        await PushSubscription.updateMany({ sellerIds: sellerId }, { $pull: { sellerIds: sellerId } });
        await PushSubscription.deleteMany({ sellerIds: { $size: 0 }, conversationIds: { $size: 0 } });
    } catch (err) {
        console.error("forgetSeller failed:", err.message);
    }
};

module.exports = { pushToSeller, pushToBuyer, forgetSeller, isAllowedEndpoint };