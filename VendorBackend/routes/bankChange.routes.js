const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const { confirmBankChange } = require("../controllers/bankChangeController");

// public, because the emailed link is the proof. Limited by address
const confirmLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 20,
    message: { message: "Too many attempts. Please try again later." },
});

router.post("/confirm", confirmLimiter, confirmBankChange);

module.exports = router;