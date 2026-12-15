// one line each time a seller is deactivated, reactivated or deleted.
// It stays even after the seller is deleted, so churn and retention numbers stay honest.
const mongoose = require("mongoose");

const sellerEventSchema = new mongoose.Schema(
    {
        sellerId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true, // no ref on purpose: the seller may no longer exist
        },

        type: {
            type: String,
            enum: ["deactivated", "reactivated", "deleted"],
            required: true,
        },

        // who did it: the seller, the admin, or the inactivity job
        source: {
            type: String,
            enum: ["seller", "admin", "inactivity"],
            required: true,
        },

        // when the seller signed up, so a deleted seller still counts in their signup month
        signedUpAt: {
            type: Date,
            required: true,
        },
    },
    { timestamps: { createdAt: true, updatedAt: false } } // createdAt is the time of the event
);

sellerEventSchema.index({ type: 1, createdAt: -1 });
sellerEventSchema.index({ sellerId: 1 });

module.exports = mongoose.model("SellerEvent", sellerEventSchema);