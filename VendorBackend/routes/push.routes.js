const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const { protect } = require("../middleware/authmiddleware");
const { getPublicKey, subscribeSeller, unsubscribeSeller, subscribeBuyer } = require("../controllers/pushController");

// the buyer routes are public, so they are limited by address
const publicLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 60,
    message: { error: "Too many requests. Please try again later." },
});

const sellerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 60,
    keyGenerator: (req) => String(req.seller._id),
    message: { error: "Too many requests. Please try again later." },
});

router.get("/public-key", publicLimiter, getPublicKey);
router.post("/seller/subscribe", protect, sellerLimiter, subscribeSeller);
router.post("/seller/unsubscribe", protect, sellerLimiter, unsubscribeSeller);
router.post("/buyer/:conversationId/subscribe", publicLimiter, subscribeBuyer);

module.exports = router;