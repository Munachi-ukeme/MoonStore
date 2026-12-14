const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const { protect } = require("../middleware/authmiddleware");
const {
    getOrderReviewStatus,
    submitOrderReview,
    getProductReviews,
    getStoreReviewSummary,
    getSellerOrderReview,
    replyToReview,
    getReviewsForAdmin,
    removeReview,
} = require("../controllers/reviewController");

const submitLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 10,
    message: { message: "Too many attempts. Please try again later." },
});

const replyLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 30,
    message: { message: "Too many attempts. Please try again later." },
});

// ── public: anyone can read ──
router.get("/product/:productId", getProductReviews);
router.get("/store/:sellerId", getStoreReviewSummary);

// ── buyer: proved by the browser session of the order ──
router.get("/order/:conversationId", getOrderReviewStatus);
router.post("/order/:conversationId", submitLimiter, submitOrderReview);

// ── seller: login required ──
router.get("/seller/order/:conversationId", protect, getSellerOrderReview);
router.post("/seller/order/:conversationId/reply", protect, replyLimiter, replyToReview);

// ── admin: admin login checked inside ──
router.get("/admin/list", getReviewsForAdmin);
router.post("/admin/:reviewId/remove", removeReview);

module.exports = router;