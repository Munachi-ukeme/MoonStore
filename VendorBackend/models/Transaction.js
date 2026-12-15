const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema(
    {
        sellerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Seller",
            required: true,
        },
        type: {
            type: String,
            enum: ["order"],
            required: true,
        },
        amount: {
            type: Number,
            required: true,
        },
        platformFee: {
            type: Number,
            default: 0,
        },
        reference: {
            type: String,
            default: "",
        },
        productIds: {
            type: [mongoose.Schema.Types.ObjectId],
            ref: "Product",
            default: [],
        },
        buyerEmail: {
            type: String,
            default: null,
        },
        buyerSessionId: {
            type: String,
            default: null,
        },

         conversationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Conversation",
            default: null,
        },
        
        paidAt: {
            type: Date,
            default: Date.now,
        },
    },
    { timestamps: true }
);

transactionSchema.index({ type: 1, paidAt: -1 });
transactionSchema.index({ sellerId: 1, paidAt: -1 });
transactionSchema.index({ sellerId: 1, type: 1, createdAt: -1 });

module.exports = mongoose.model("Transaction", transactionSchema);
