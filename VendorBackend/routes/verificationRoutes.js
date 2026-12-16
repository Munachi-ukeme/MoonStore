const express = require("express")
const router = express.Router()
const rateLimit = require("express-rate-limit")
const { protect } = require("../middleware/authmiddleware")
const { getVerificationStatus, startVerification } = require("../controllers/verificationController")

// extra safety net on top of the per-seller daily limit
const verifyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: { message: "Too many attempts. Please try again in an hour." }
})

// GET /api/verification/status
router.get("/status", protect, getVerificationStatus)

// POST /api/verification/start
router.post("/start", protect, verifyLimiter, startVerification)

module.exports = router