const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const { protect } = require("../middleware/authmiddleware");
const {
  trackStoreVisit,
  trackProductClick,
  getAnalyticsSummary,
  getDashboardOverview,
} = require("../controllers/AnalyticsController");

// public routes: stop anyone from filling the database with fake visits
const trackLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  message: { error: "Too many requests" },
});

router.post("/store-visit", trackLimiter, trackStoreVisit);
router.post("/product-click", trackLimiter, trackProductClick);
router.get("/summary", protect, getAnalyticsSummary);
router.get("/overview", protect, getDashboardOverview);

module.exports = router;