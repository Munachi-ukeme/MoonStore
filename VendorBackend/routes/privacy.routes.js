const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const { protect } = require("../middleware/authmiddleware");
const { submitPrivacyRequest, getMyData } = require("../controllers/privacyController");

// the form is public, so it is limited by address
const requestLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    message: { message: "Too many requests. Please try again later." },
});

const myDataLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 20,
    keyGenerator: (req) => String(req.seller._id),
    message: { message: "Too many requests. Please try again later." },
});

router.post("/request", requestLimiter, submitPrivacyRequest);
router.get("/my-data", protect, myDataLimiter, getMyData);

module.exports = router;