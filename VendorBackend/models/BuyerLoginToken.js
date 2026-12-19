const mongoose = require("mongoose");

const buyerLoginTokenSchema = new mongoose.Schema(
    {
        buyerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Buyer",
            required: true,
        },
        tokenHash: {
            type: String,
            required: true,
            unique: true,
        },
        // "login" and "confirm" are emailed links. "code" is a 6-digit code typed into the app
        purpose: {
            type: String,
            enum: ["login", "confirm", "code"],
            required: true,
        },
        // only for "code": the scrambled code and how many wrong tries were made
        codeHash: {
            type: String,
            default: null,
        },
        attempts: {
            type: Number,
            default: 0,
        },
        sessionId: {
            type: String,
            default: null,
        },
        conversationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Conversation",
            default: null,
        },
        usedAt: {
            type: Date,
            default: null,
        },
        expiresAt: {
            type: Date,
            required: true,
        },
    },
    { timestamps: true }
);

// MongoDB removes expired links by itself
buyerLoginTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
buyerLoginTokenSchema.index({ buyerId: 1, createdAt: -1 });

module.exports = mongoose.model("BuyerLoginToken", buyerLoginTokenSchema);