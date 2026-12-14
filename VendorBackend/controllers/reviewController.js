const mongoose = require("mongoose");
const OrderReview = require("../models/OrderReview");
const Conversation = require("../models/Conversation");
const { verifyAdmin } = require("./adminController");

const COMMENT_MAX = 300;
const PAGE_SIZE = 10;

const sendServerError = (res, err, where) => {
    console.error(`${where} error:`, err.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
};

const isRating = (value) => Number.isInteger(value) && value >= 1 && value <= 5;

// reviews are public, so no links or phone numbers (stops adverts and deals outside MoonStore)
const containsLinkOrPhone = (text) => {
    const linkPattern = /(https?:\/\/|www\.|wa\.me|t\.me|bit\.ly|[a-z0-9-]+\.(com|ng|net|org|co|io|me|ly|app|xyz|info|biz|link|shop|store|site|online)\b)/i;
    const spelledOut = /\b(dot\s*com|dot\s*ng)\b/i;
    const longNumber = /(?:\d[\s.\-]*){10,}/;

    return linkPattern.test(text) || spelledOut.test(text) || longNumber.test(text);
};

const cleanText = (value) => (typeof value === "string" ? value.trim().slice(0, COMMENT_MAX) : "");

const firstNameOf = (name) => {
    if (typeof name !== "string") return "";
    return name.trim().split(/\s+/)[0].slice(0, 20);
};

const publicReview = (review) => ({
    storeRating: review.storeRating,
    items: review.items,
    comment: review.comment,
    replyText: review.replyText,
    repliedAt: review.repliedAt,
    createdAt: review.createdAt,
});

// ── GET /api/reviews/order/:conversationId ──
// the buyer's order page asks: can I review this order yet?
const getOrderReviewStatus = async (req, res) => {
    try {
        const { conversationId } = req.params;
        const sessionId = req.headers["x-session-id"];

        if (!mongoose.isValidObjectId(conversationId)) {
            return res.status(404).json({ message: "Order not found" });
        }

        const conversation = await Conversation.findById(conversationId)
            .select("buyerSessionId orderStage orderedProductSnapshot")
            .lean();

        if (!conversation) {
            return res.status(404).json({ message: "Order not found" });
        }

        if (conversation.buyerSessionId !== sessionId) {
            return res.status(403).json({ message: "Access denied" });
        }

        const existing = await OrderReview.findOne({ conversationId }).lean();

        if (existing) {
            return res.json({
                status: "reviewed",
                review: existing.isRemoved ? null : publicReview(existing),
            });
        }

        if (conversation.orderStage !== "released") {
            return res.json({ status: "not_ready" });
        }

        // one line per product, even if it was ordered in two colours
        const seen = new Set();
        const items = [];
        (conversation.orderedProductSnapshot || []).forEach((item) => {
            const id = String(item.productId);
            if (seen.has(id)) return;
            seen.add(id);
            items.push({ productId: id, name: item.name, image: item.image || "" });
        });

        res.json({ status: "open", items });
    } catch (err) {
        sendServerError(res, err, "getOrderReviewStatus");
    }
};

// ── POST /api/reviews/order/:conversationId ──
const submitOrderReview = async (req, res) => {
    try {
        const { conversationId } = req.params;
        const sessionId = req.headers["x-session-id"];
        const { storeRating, itemRatings, comment } = req.body;

        if (!mongoose.isValidObjectId(conversationId)) {
            return res.status(404).json({ message: "Order not found" });
        }

        if (!isRating(storeRating)) {
            return res.status(400).json({ message: "Please rate the store from 1 to 5 stars" });
        }

        if (!Array.isArray(itemRatings)) {
            return res.status(400).json({ message: "Please rate every product" });
        }

        const cleanComment = cleanText(comment);
        if (cleanComment && containsLinkOrPhone(cleanComment)) {
            return res.status(400).json({ message: "Please remove links and phone numbers from your comment" });
        }

        const conversation = await Conversation.findById(conversationId)
            .select("buyerSessionId sellerId orderStage orderedProductSnapshot buyerName")
            .lean();

        if (!conversation) {
            return res.status(404).json({ message: "Order not found" });
        }

        if (conversation.buyerSessionId !== sessionId) {
            return res.status(403).json({ message: "Access denied" });
        }

        // only after the money is released, and never while a dispute is open
        if (conversation.orderStage !== "released") {
            return res.status(400).json({ message: "You can review this order after the seller has been paid" });
        }

        // the products come from the saved order, never from the request
        const names = {};
        (conversation.orderedProductSnapshot || []).forEach((item) => {
            names[String(item.productId)] = item.name;
        });
        const expectedIds = Object.keys(names);

        const given = {};
        for (const entry of itemRatings) {
            if (!entry || typeof entry.productId !== "string" || !isRating(entry.rating) || given[entry.productId]) {
                return res.status(400).json({ message: "Please rate every product from 1 to 5 stars" });
            }
            given[entry.productId] = entry.rating;
        }

        const givenIds = Object.keys(given);
        const matches =
            givenIds.length === expectedIds.length && expectedIds.every((id) => given[id] !== undefined);

        if (!matches) {
            return res.status(400).json({ message: "Please rate every product from 1 to 5 stars" });
        }

        await OrderReview.create({
            conversationId: conversation._id,
            sellerId: conversation.sellerId,
            buyerFirstName: firstNameOf(conversation.buyerName),
            storeRating,
            items: expectedIds.map((id) => ({ productId: id, productName: names[id], rating: given[id] })),
            comment: cleanComment,
        });

        res.status(201).json({ message: "Thank you for your review" });
    } catch (err) {
        if (err.code === 11000) {
            return res.status(409).json({ message: "You have already reviewed this order" });
        }
        sendServerError(res, err, "submitOrderReview");
    }
};

// ── GET /api/reviews/product/:productId?page=1 ── (public)
const getProductReviews = async (req, res) => {
    try {
        const { productId } = req.params;

        if (!mongoose.isValidObjectId(productId)) {
            return res.status(404).json({ message: "Product not found" });
        }

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const productObjectId = new mongoose.Types.ObjectId(productId);
        const match = { "items.productId": productObjectId, isRemoved: false };

        const [stats, reviews] = await Promise.all([
            OrderReview.aggregate([
                { $match: match },
                { $unwind: "$items" },
                { $match: { "items.productId": productObjectId } },
                { $group: { _id: null, average: { $avg: "$items.rating" }, count: { $sum: 1 } } },
            ]),
            OrderReview.find(match)
                .sort({ createdAt: -1 })
                .skip((page - 1) * PAGE_SIZE)
                .limit(PAGE_SIZE + 1)
                .select("items comment buyerFirstName createdAt replyText repliedAt")
                .lean(),
        ]);

        const hasMore = reviews.length > PAGE_SIZE;

        const list = reviews.slice(0, PAGE_SIZE).map((review) => {
            const mine = review.items.find((item) => String(item.productId) === productId);
            return {
                _id: review._id,
                rating: mine ? mine.rating : 0,
                comment: review.comment,
                buyerFirstName: review.buyerFirstName,
                createdAt: review.createdAt,
                replyText: review.replyText,
                repliedAt: review.repliedAt,
            };
        });

        res.json({
            reviews: list,
            averageRating: stats.length ? stats[0].average : 0,
            totalReviews: stats.length ? stats[0].count : 0,
            hasMore,
        });
    } catch (err) {
        sendServerError(res, err, "getProductReviews");
    }
};

// ── GET /api/reviews/store/:sellerId ── (public)
const getStoreReviewSummary = async (req, res) => {
    try {
        const { sellerId } = req.params;

        if (!mongoose.isValidObjectId(sellerId)) {
            return res.status(404).json({ message: "Store not found" });
        }

        const stats = await OrderReview.aggregate([
            { $match: { sellerId: new mongoose.Types.ObjectId(sellerId), isRemoved: false } },
            { $group: { _id: null, average: { $avg: "$storeRating" }, count: { $sum: 1 } } },
        ]);

        res.set("Cache-Control", "public, max-age=60");
        res.json({
            averageRating: stats.length ? stats[0].average : 0,
            totalReviews: stats.length ? stats[0].count : 0,
        });
    } catch (err) {
        sendServerError(res, err, "getStoreReviewSummary");
    }
};

// ── GET /api/reviews/seller/order/:conversationId ── (seller login)
const getSellerOrderReview = async (req, res) => {
    try {
        const { conversationId } = req.params;

        if (!mongoose.isValidObjectId(conversationId)) {
            return res.status(404).json({ message: "Order not found" });
        }

        const review = await OrderReview.findOne({
            conversationId,
            sellerId: req.seller._id,
            isRemoved: false,
        }).lean();

        res.json({ review: review ? publicReview(review) : null });
    } catch (err) {
        sendServerError(res, err, "getSellerOrderReview");
    }
};

// ── POST /api/reviews/seller/order/:conversationId/reply ── (seller login, one reply only)
const replyToReview = async (req, res) => {
    try {
        const { conversationId } = req.params;

        if (!mongoose.isValidObjectId(conversationId)) {
            return res.status(404).json({ message: "Order not found" });
        }

        const text = cleanText(req.body.text);

        if (!text) {
            return res.status(400).json({ message: "Please write your reply" });
        }

        if (containsLinkOrPhone(text)) {
            return res.status(400).json({ message: "Please remove links and phone numbers from your reply" });
        }

        // one reply only: the filter needs the reply to be empty
        const updated = await OrderReview.findOneAndUpdate(
            { conversationId, sellerId: req.seller._id, isRemoved: false, replyText: "" },
            { $set: { replyText: text, repliedAt: new Date() } },
            { new: true }
        ).lean();

        if (!updated) {
            return res.status(400).json({ message: "You have already replied, or this review is not available" });
        }

        res.json({ review: publicReview(updated) });
    } catch (err) {
        sendServerError(res, err, "replyToReview");
    }
};

// ── GET /api/reviews/admin/list ── (admin login)
const getReviewsForAdmin = async (req, res) => {
    try {
        if (!verifyAdmin(req, res)) return;

        const reviews = await OrderReview.find({ isRemoved: false })
            .sort({ createdAt: -1 })
            .limit(100)
            .populate("sellerId", "businessName slug")
            .lean();

        res.json({ reviews });
    } catch (err) {
        sendServerError(res, err, "getReviewsForAdmin");
    }
};

// ── POST /api/reviews/admin/:reviewId/remove ── (admin login)
const removeReview = async (req, res) => {
    try {
        if (!verifyAdmin(req, res)) return;

        const { reviewId } = req.params;

        if (!mongoose.isValidObjectId(reviewId)) {
            return res.status(404).json({ message: "Review not found" });
        }

        const result = await OrderReview.updateOne(
            { _id: reviewId, isRemoved: false },
            { $set: { isRemoved: true, removedAt: new Date(), removedReason: cleanText(req.body.reason) } }
        );

        if (result.modifiedCount === 0) {
            return res.status(404).json({ message: "Review not found" });
        }

        res.json({ message: "Review removed" });
    } catch (err) {
        sendServerError(res, err, "removeReview");
    }
};

module.exports = {
    getOrderReviewStatus,
    submitOrderReview,
    getProductReviews,
    getStoreReviewSummary,
    getSellerOrderReview,
    replyToReview,
    getReviewsForAdmin,
    removeReview,
};