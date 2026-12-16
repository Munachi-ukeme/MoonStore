const express = require("express")
const router = express.Router()
const {
  requestSignupConfirmation,
  confirmSignup,
  loginSeller,
  resetPassword,
  forgotPassword,
} = require("../controllers/authController")
const rateLimit = require("express-rate-limit")
const { body } = require("express-validator")

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  message: {
    error: "Too many login attempts. Please try again after 15 minutes."
  }
})

const signupRequestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: { message: "Too many signup attempts. Please try again in an hour." }
})

const confirmSignupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: { message: "Too many attempts. Please try again in an hour." }
})

const forgotPasswordLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { message: "Too many reset requests. Please try again in an hour." }
})

const HEARD_OPTIONS = ["Facebook", "Threads", "Google Search", "Referred by a friend", "Ads", "Instagram", "Other"]

// signup rules (the password is hashed right after this check)
const signupRequestValidation = [
  body("businessName")
    .trim()
    .isLength({ min: 2, max: 60 }).withMessage("Business name must be 2 to 60 characters"),
  body("email")
    .trim()
    .isEmail().withMessage("Please enter a valid email")
    .isLength({ max: 254 }).withMessage("Please enter a valid email"),
  body("password")
    .isLength({ min: 8, max: 72 }).withMessage("Password must be 8 to 72 characters"),
  body("whatsappNumber")
    .trim()
    .custom((value) => {
      if (!/^\d{13}$/.test(value)) {
        throw new Error("WhatsApp number must be 13 digits, e.g. 2348012345678")
      }
      if (!value.startsWith("234")) {
        throw new Error("MoonStore is currently only available to sellers in Nigeria.")
      }
      return true
    }),
  body("howHeardAboutUs")
    .isIn(HEARD_OPTIONS).withMessage("Please tell us how you heard about MoonStore"),
  body("howHeardAboutUsOther")
    .optional()
    .isString().withMessage("Invalid details")
    .isLength({ max: 100 }).withMessage("Please keep it under 100 characters"),
]

// login validation rules
const loginValidation = [
  body("email")
    .trim()
    .isEmail().withMessage("Please enter a valid email"),
  body("password")
    .notEmpty().withMessage("Password is required"),
]

// POST /api/auth/request-signup-confirmation — sends the email link
router.post("/request-signup-confirmation", signupRequestLimiter, signupRequestValidation, requestSignupConfirmation)

// POST /api/auth/confirm-signup — the emailed link is opened, the store account is created
router.post("/confirm-signup", confirmSignupLimiter, confirmSignup)

// POST /api/auth/login
router.post("/login", loginLimiter, loginValidation, loginSeller)

router.post("/forgot-password", forgotPasswordLimiter, forgotPassword);
router.post("/reset-password", resetPassword);

module.exports = router