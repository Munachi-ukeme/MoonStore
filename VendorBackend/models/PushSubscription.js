const mongoose = require("mongoose");

// one row per phone or browser that agreed to get notifications.
// One phone can belong to several sellers (a shared shop phone), to buyer orders, or both
const pushSubscriptionSchema = new mongoose.Schema({
    endpoint: { type: String, required: true, unique: true },
    keys: {
        p256dh: { type: String, required: true },
        auth: { type: String, required: true },
    },
    // every seller who has logged in on this phone. Logging out does not remove them
    sellerIds: { type: [mongoose.Schema.Types.ObjectId], default: [], index: true },
    // the buyer orders this phone follows (buyers have no account, so it is per order)
    conversationIds: { type: [mongoose.Schema.Types.ObjectId], default: [], index: true },
    // refreshed every time the app re-saves it; a phone that goes quiet for 180 days is forgotten
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 180 },
});

module.exports = mongoose.model("PushSubscription", pushSubscriptionSchema);