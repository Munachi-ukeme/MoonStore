const mongoose = require("mongoose");

// one row per phone or browser that agreed to get notifications
// a seller's row belongs to the seller; a buyer's row belongs to one order, because buyers have no account
const pushSubscriptionSchema = new mongoose.Schema({
    role: { type: String, enum: ["seller", "buyer"], required: true },
    sellerId: { type: mongoose.Schema.Types.ObjectId, ref: "Seller", default: null, index: true },
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", default: null, index: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
        p256dh: { type: String, required: true },
        auth: { type: String, required: true },
    },
    // refreshed every time the app re-saves it; a phone that goes quiet for 180 days is forgotten
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 180 },
});

module.exports = mongoose.model("PushSubscription", pushSubscriptionSchema);