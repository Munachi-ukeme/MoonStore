// one review per completed order: stars for the store, stars for each product, one short comment
const mongoose = require("mongoose");

const orderReviewSchema = new mongoose.Schema(
    {
        conversationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Conversation",
            required: true,
            unique: true, // one review per order
        },

        sellerId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Seller",
            required: true,
        },

        // first name only, so no full names are shown in public
        buyerFirstName: {
            type: String,
            default: "",
            maxlength: 20,
        },

        storeRating: {
            type: Number,
            required: true,
            min: 1,
            max: 5,
        },

        items: [
            {
                _id: false,
                productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
                productName: { type: String, default: "" },
                rating: { type: Number, required: true, min: 1, max: 5 },
            },
        ],

        comment: {
            type: String,
            default: "",
            maxlength: 300,
        },

        // the seller's one public reply
        replyText: {
            type: String,
            default: "",
            maxlength: 300,
        },
        repliedAt: {
            type: Date,
            default: null,
        },

        // admin can remove an abusive review. It stays saved, so the buyer cannot post a second one
        isRemoved: {
            type: Boolean,
            default: false,
        },
        removedAt: {
            type: Date,
            default: null,
        },
        removedReason: {
            type: String,
            default: "",
            maxlength: 300,
        },
    },
    { timestamps: true }
);

orderReviewSchema.index({ sellerId: 1, isRemoved: 1, createdAt: -1 });
orderReviewSchema.index({ "items.productId": 1, isRemoved: 1, createdAt: -1 });

module.exports = mongoose.model("OrderReview", orderReviewSchema);