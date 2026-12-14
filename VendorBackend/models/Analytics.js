const mongoose = require("mongoose");

const analyticsSchema = new mongoose.Schema(
  {
    sellerId: { type: mongoose.Schema.Types.ObjectId, ref: "Seller", required: true },
    type: {
      type: String,
      enum: ["store_visit", "product_click"],
      required: true,
    },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", default: null },
    referrer: { type: String, default: "" },
    sessionId: { type: String, default: "" },
  },
  { timestamps: true }
);

// every dashboard query filters by seller, type and date
analyticsSchema.index({ sellerId: 1, type: 1, createdAt: -1 });

module.exports = mongoose.model("Analytics", analyticsSchema);