const express = require("express");
const rateLimit = require("express-rate-limit");
const { protect } = require("../middleware/authmiddleware");
const { getBanks, verifyAccount } = require("../controllers/bankController");

const router = express.Router();

// counted per logged-in seller, so a shared phone network does not block everyone.
// protect runs first, so req.seller always exists here.
const resolveLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 20,
    keyGenerator: (req) => String(req.seller._id),
    message: { message: "Too many attempts. Please wait a few minutes and try again." },
});

router.get("/", protect, getBanks);
router.post("/resolve", protect, resolveLimiter, verifyAccount);

module.exports = router;