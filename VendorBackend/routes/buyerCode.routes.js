const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const { requestLoginCode, verifyLoginCode } = require("../controllers/buyerCodeController");

// phone networks share addresses, so the limits are generous. Each code also dies after 5 wrong tries
const requestLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 20,
    message: { error: "Too many requests. Please try again later." },
});

const verifyLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 40,
    message: { error: "Too many tries. Please try again later." },
});

router.post("/request", requestLimiter, requestLoginCode);
router.post("/verify", verifyLimiter, verifyLoginCode);

module.exports = router;