const { validationResult } = require("express-validator");
const Seller = require("../models/Seller");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const mongoose = require("mongoose");
const PendingSignup = require("../models/PendingSignup");


// Helper function: convert business name to URL slug ("Chinwe Fashion" -> "chinwe-fashion")
const generateSlug = (businessName) => {
  return businessName
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, "-");
};

const SIGNUP_LINK_MINUTES = 30;
const RESEND_WAIT_SECONDS = 60;

// store names that would clash with real pages (add every top-level route of your app)
const RESERVED_SLUGS = new Set([
  "login", "register", "signup", "dashboard", "admin", "api", "my-orders",
  "orders", "products", "settings", "forgot-password", "reset-password",
  "refund-rules", "terms", "privacy", "about", "contact", "help", "store",
]);

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

// POST /api/auth/request-signup-confirmation
const requestSignupConfirmation = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }

    const { businessName, email, password, whatsappNumber, howHeardAboutUs, howHeardAboutUsOther } = req.body;

    if (
      typeof businessName !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      typeof whatsappNumber !== "string" ||
      typeof howHeardAboutUs !== "string"
    ) {
      return res.status(400).json({ message: "Invalid details" });
    }

    const cleanEmail = email.trim();
    const cleanName = businessName.trim();

    const existingSeller = await Seller.findOne({ email: cleanEmail });
    if (existingSeller) {
      return res.status(400).json({ message: "Email already registered" });
    }

    // stops anyone from using our signup to flood an inbox
    const recent = await PendingSignup.findOne({ email: cleanEmail });
    if (recent && Date.now() - recent.createdAt.getTime() < RESEND_WAIT_SECONDS * 1000) {
      return res.status(429).json({ message: "Please wait a minute before asking for another email." });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const rawToken = crypto.randomBytes(32).toString("hex");

    // one pending signup per email: a new request replaces the old link
    await PendingSignup.findOneAndUpdate(
      { email: cleanEmail },
      {
        email: cleanEmail,
        tokenHash: hashToken(rawToken),
        businessName: cleanName,
        hashedPassword,
        whatsappNumber: whatsappNumber.trim(),
        howHeardAboutUs,
        howHeardAboutUsOther: typeof howHeardAboutUsOther === "string" ? howHeardAboutUsOther.trim().slice(0, 100) : "",
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + SIGNUP_LINK_MINUTES * 60 * 1000),
      },
      { upsert: true, setDefaultsOnInsert: true }
    );

    const { sendSignupConfirmationEmail } = require("../utils/mailer");
    sendSignupConfirmationEmail(cleanEmail, cleanName, rawToken).catch((err) => {
      console.error("Signup confirmation email error:", err.message);
    });

    res.status(200).json({ message: "Confirmation email sent" });
  } catch (error) {
    console.error("Request signup error:", error.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

// POST /api/auth/confirm-signup   body: { token }
// The email link is clicked → the store account is created and the seller is logged in.
const confirmSignup = async (req, res) => {
  try {
    const { token } = req.body;

    if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
      return res.status(400).json({ message: "This link is invalid or has expired." });
    }

    const pending = await PendingSignup.findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() },
    });

    if (!pending) {
      return res.status(400).json({
        message: "This link has expired or was already used. If you already confirmed your email, please log in.",
      });
    }

    const existingSeller = await Seller.findOne({ email: pending.email });
    if (existingSeller) {
      await PendingSignup.deleteOne({ _id: pending._id });
      return res.status(400).json({ message: "Email already registered. Please log in." });
    }

    let baseSlug = generateSlug(pending.businessName) || "store";
    if (RESERVED_SLUGS.has(baseSlug)) baseSlug = `${baseSlug}-store`;

    let seller = null;
    let slug = baseSlug;

    for (let attempt = 0; attempt < 5 && !seller; attempt++) {
      if (attempt > 0) {
        slug = `${baseSlug}-${Math.floor(1000 + Math.random() * 9000)}`;
      }
      try {
        seller = await Seller.create({
          businessName: pending.businessName,
          email: pending.email,
          password: pending.hashedPassword,
          whatsappNumber: pending.whatsappNumber,
          howHeardAboutUs: pending.howHeardAboutUs,
          howHeardAboutUsOther: pending.howHeardAboutUsOther || "",
          slug,
          onboardingStatus: "pending",
          subaccountVerified: false,
          isActive: true,
        });
      } catch (createErr) {
        if (createErr.code === 11000 && createErr.keyPattern && createErr.keyPattern.slug) continue;
        if (createErr.code === 11000) {
          await PendingSignup.deleteOne({ _id: pending._id });
          return res.status(400).json({ message: "Email already registered. Please log in." });
        }
        throw createErr;
      }
    }

    if (!seller) {
      return res.status(500).json({ message: "Something went wrong. Please try again." });
    }

    await PendingSignup.deleteOne({ _id: pending._id });

    const authToken = jwt.sign({ id: seller._id }, process.env.JWT_SECRET, { expiresIn: "30d" });

    res.status(201).json({
      message: "Account created",
      token: authToken,
      seller: {
        id: seller._id,
        businessName: seller.businessName,
        email: seller.email,
        slug: seller.slug,
        isActive: seller.isActive,
        bankDetails: seller.bankDetails,
        subaccountVerified: seller.subaccountVerified,
        onboardingStatus: seller.onboardingStatus,
        deliveryOptions: seller.deliveryOptions,
      },
    });
  } catch (error) {
    console.error("Confirm signup error:", error.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

// LOGIN SELLER
// POST /api/auth/login
const loginSeller = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ message: errors.array()[0].msg });
    }

    const { email, password } = req.body;

    if (typeof email !== "string" || typeof password !== "string") {
      return res.status(400).json({ error: "Invalid email or password" });
    }

    const seller = await Seller.findOne({ email });
    if (!seller) {
      return res.status(400).json({ error: "Invalid email or password" });
    }

    const isMatch = await bcrypt.compare(password, seller.password);
    if (!isMatch) {
      return res.status(400).json({ error: "Invalid email or password" });
    }

    const token = jwt.sign(
      { id: seller._id },
      process.env.JWT_SECRET,
      { expiresIn: "30d" }
    );

    res.json({
      message: "Login successful",
      token,
      seller: {
        id: seller._id,
        businessName: seller.businessName,
        email: seller.email,
        slug: seller.slug,
        isActive: seller.isActive,
        tagline: seller.tagline,
        whatsappNumber: seller.whatsappNumber,
        phoneNumber: seller.phoneNumber,
        address: seller.address,
        logo: seller.logo,
        bannerImage: seller.bannerImage,
        bankDetails: seller.bankDetails,
        subaccountVerified: seller.subaccountVerified,
        onboardingStatus: seller.onboardingStatus,
        deliveryOptions: seller.deliveryOptions,
      },
    });
  } catch (error) {
    console.error("Login error:", error.message);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};

// FORGOT PASSWORD
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (typeof email !== "string") {
      return res.status(200).json({ message: "If that email exists, a reset link has been sent" });
    }
    const seller = await Seller.findOne({ email });

    if (!seller) {
      return res
        .status(200)
        .json({ message: "If that email exists, a reset link has been sent" });
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    seller.resetPasswordToken = resetToken;
    seller.resetPasswordExpires = Date.now() + 5 * 60 * 1000; // 5 minutes
    await seller.save();

    const { sendPasswordResetEmail } = require("../utils/mailer");
    sendPasswordResetEmail(seller.email, seller.businessName, resetToken).catch(
      (err) => console.error("Reset email error:", err.message)
    );

    res
      .status(200)
      .json({ message: "If that email exists, a reset link has been sent" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

// RESET PASSWORD
const resetPassword = async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    if (typeof token !== "string" || typeof newPassword !== "string" || newPassword.length < 6) {
      return res.status(400).json({ message: "Reset link is invalid, or the password is shorter than 6 characters" });
    }

    const seller = await Seller.findOne({
      resetPasswordToken: token,
      resetPasswordExpires: { $gt: Date.now() },
    });

    if (!seller) {
      return res
        .status(400)
        .json({ message: "Reset link is invalid or has expired" });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    seller.password = hashedPassword;
    seller.resetPasswordToken = null;
    seller.resetPasswordExpires = null;
    await seller.save();

    res.status(200).json({ message: "Password reset successful" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  loginSeller,
  resetPassword,
  forgotPassword,
  requestSignupConfirmation,
  confirmSignup,
};