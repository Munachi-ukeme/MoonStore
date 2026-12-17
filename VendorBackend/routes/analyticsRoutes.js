const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const { protect } = require("../middleware/authmiddleware");
const {
  trackStoreVisit,
  trackProductClick,
  getDashboardOverview,
  getWeeklyReport,
  setWeeklyReportEmail,
} = require("../controllers/AnalyticsController");

// public routes: stop anyone from filling the database with fake visits
const trackLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  message: { error: "Too many requests" },
});

// the on/off switch is rarely used, so a low limit per seller is plenty
const emailSwitchLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => String(req.seller._id),
  message: { error: "Too many changes. Please try again later." },
});

router.post("/store-visit", trackLimiter, trackStoreVisit);
router.post("/product-click", trackLimiter, trackProductClick);
router.get("/overview", protect, getDashboardOverview);
router.get("/weekly-report", protect, getWeeklyReport);
router.put("/weekly-report/email", protect, emailSwitchLimiter, setWeeklyReportEmail);

module.exports = router;