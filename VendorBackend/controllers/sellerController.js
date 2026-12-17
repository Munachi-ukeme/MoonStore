const Seller = require("../models/Seller");
const Product = require("../models/Product");
const Category = require("../models/Category");
const ExitSurvey = require("../models/ExitSurvey");
const bcrypt = require("bcryptjs");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const OrderReview = require("../models/OrderReview");
const SellerEvent = require("../models/SellerEvent");
const { sendBankChangedEmail } = require("../utils/mailer")
const { EXIT_REASONS } = require("../utils/exitReasons");
const { createPayoutAccount, resolveBankAccount } = require("../utils/escrowpay");
const { cloudinary } = require("../middleware/upload");

// fields the browser must never receive
const SAFE_SELECT = "-password -resetPasswordToken -resetPasswordExpires -escrowPayMerchantRef -payoutAccountId -buyerEmails";

// CHANGE PASSWORD
// PUT /api/seller/change-password
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
      return res.status(400).json({ message: "Enter your current password and a new password" });
    }

    if (newPassword.length < 6 || newPassword.length > 72) {
      return res.status(400).json({ message: "The new password must be between 6 and 72 characters" });
    }

    const seller = await Seller.findById(req.seller._id);

    if (!seller) {
      return res.status(404).json({ message: "Seller not found" });
    }

    const isMatch = await bcrypt.compare(currentPassword, seller.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Current password is incorrect" });
    }

    if (newPassword === currentPassword) {
      return res.status(400).json({ message: "This is the current password, change it" });
    }

    const salt = await bcrypt.genSalt(10);
    seller.password = await bcrypt.hash(newPassword, salt);
    await seller.save();

    res.json({ message: "Password changed successfully" });
  } catch (error) {
    console.error("Change password error:", error.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};


// DELETE SELLER ACCOUNT. The seller picks a reason and types their password to confirm
const deleteSeller = async (req, res) => {
  try {
    const { reasonCategory, reason, password } = req.body;

    if (typeof reasonCategory !== "string" || !EXIT_REASONS[reasonCategory]) {
      return res.status(400).json({ error: "Please choose a reason for leaving." });
    }

    const note = typeof reason === "string" ? reason.trim().slice(0, 500) : "";

    if (reasonCategory === "other" && note.length < 10) {
      return res.status(400).json({ error: "Please tell us a little more (at least 10 characters)." });
    }

    if (typeof password !== "string" || !password) {
      return res.status(400).json({ error: "Please enter your password to confirm." });
    }

    const seller = await Seller.findById(req.seller._id);

    if (!seller) {
      return res.status(404).json({ message: "Seller not found" });
    }

    const isMatch = await bcrypt.compare(password, seller.password);
    if (!isMatch) {
      return res.status(400).json({ error: "Your password is not correct." });
    }

    const activeEscrowCount = await Conversation.countDocuments({
      sellerId: seller._id,
      escrowStatus: { $in: ["held", "disputed"] },
    });

    if (activeEscrowCount > 0) {
      return res.status(400).json({
        error: `You still have ${activeEscrowCount} order(s) with money held in escrow. Please wait until they are completed before deleting your account.`,
      });
    }

    await ExitSurvey.create({
      businessName: seller.businessName,
      email: seller.email,
      whatsappNumber: seller.whatsappNumber,
      slug: seller.slug,
      reasonCategory,
      reason: note || EXIT_REASONS[reasonCategory],
    });

    // one shared routine removes everything that belongs to the seller
    await deleteSellerData(seller);
    await recordSellerEvent(seller, "deleted", "seller");

    res.json({ message: "Account and all data deleted successfully" });
  } catch (error) {
    console.error("Delete seller error:", error.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

// GET CURRENT SELLER — returns fresh seller data from the database
// GET /api/seller/me
const getMe = async (req, res) => {
  try {
    const seller = await Seller.findById(req.seller._id).select(SAFE_SELECT);

    if (!seller) {
      return res.status(404).json({ message: "Seller not found" });
    }

    res.json({ seller });
  } catch (error) {
    console.error("Get me error:", error.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

const MAX_DELIVERY_OPTIONS = 10;

const updateDeliveryOptions = async (req, res) => {
  try {
    const { options } = req.body;

    if (!Array.isArray(options) || options.length === 0) {
      return res.status(400).json({ message: "Add at least one delivery option" });
    }

    if (options.length > MAX_DELIVERY_OPTIONS) {
      return res.status(400).json({ message: `You can add up to ${MAX_DELIVERY_OPTIONS} delivery options` });
    }

    const cleaned = [];
    const seenLabels = new Set();

    for (const option of options) {
      const label = option && typeof option.label === "string" ? option.label.trim() : "";
      const price = option ? option.price : undefined;
      const estimatedDays = option ? option.estimatedDays : undefined;

      if (!label || label.length > 40) {
        return res.status(400).json({ message: "Each delivery option needs a name of up to 40 characters" });
      }

      if (typeof price !== "number" || !Number.isInteger(price) || price < 0 || price > 1000000) {
        return res.status(400).json({ message: `Enter a valid price for "${label}"` });
      }

      if (typeof estimatedDays !== "number" || !Number.isInteger(estimatedDays) || estimatedDays < 1 || estimatedDays > 60) {
        return res.status(400).json({ message: `Delivery days for "${label}" must be a whole number from 1 to 60` });
      }

      const key = label.toLowerCase();
      if (seenLabels.has(key)) {
        return res.status(400).json({ message: `"${label}" is listed more than once` });
      }
      seenLabels.add(key);

      cleaned.push({ label, price, estimatedDays });
    }

    const seller = await Seller.findByIdAndUpdate(
      req.seller._id,
      { deliveryOptions: cleaned },
      { new: true }
    ).select(SAFE_SELECT);

    res.json({ seller });
  } catch (err) {
    console.error("Delivery options error:", err.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

const retryPayoutSetup = async (req, res) => {
  try {
    const seller = await Seller.findById(req.seller._id);

    if (!seller) {
      return res.status(404).json({ message: "Seller not found" });
    }

    if (seller.onboardingStatus === "completed") {
      return res.status(400).json({ message: "Your payout setup is already complete" });
    }

    if (!seller.escrowPayMerchantRef) {
      return res.status(400).json({
        message: "Your identity verification was not completed. Please contact MoonStore support.",
      });
    }

    const bank = seller.bankDetails || {};
    if (!bank.accountNumber || !bank.bankCode) {
      return res.status(400).json({ message: "Your bank details are missing. Please contact MoonStore support." });
    }

    const payoutResult = await createPayoutAccount({
      ownerType: "party",
      ownerId: seller.escrowPayMerchantRef,
      bankCode: bank.bankCode,
      accountNumber: bank.accountNumber,
      isDefault: true,
    });
    const payoutData = payoutResult.data && payoutResult.data.data;

    if (payoutResult.status === 409) {
      return res.status(409).json({
        message: "This bank account is already linked to another MoonStore store. Change your bank account, or contact MoonStore support.",
      });
    }

    if (
      payoutResult.status === 422 &&
      payoutResult.data &&
      payoutResult.data.detail &&
      payoutResult.data.detail.code === "account_name_mismatch"
    ) {
      return res.status(422).json({
        message: "The account name does not match the name on your NIN. Use a bank account in your own name.",
      });
    }

    if (
      !payoutResult.ok ||
      !payoutData ||
      !payoutData.id ||
      payoutData.status !== "verified" ||
      payoutData.payout_eligible !== true
    ) {
      console.error("Payout setup failed:", payoutResult.status, JSON.stringify(payoutResult.data));
      return res.status(500).json({
        message: "We couldn't set up your payout account right now. Please try again shortly.",
      });
    }

    seller.payoutAccountId = payoutData.id;
    seller.onboardingStatus = "completed";
    seller.subaccountVerified = true;
    await seller.save();

    res.json({ message: "Payout setup complete" });
  } catch (err) {
    console.error("Payout setup error:", err.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

const BANK_CHANGE_WAIT_HOURS = 24;

// change the payout account of an already verified seller
const changeBankAccount = async (req, res) => {
  try {
    const { password, accountNumber, bankCode, bankName } = req.body;

    if (typeof password !== "string" || !password) {
      return res.status(400).json({ message: "Enter your password to confirm" });
    }

    if (typeof accountNumber !== "string" || !/^\d{10}$/.test(accountNumber)) {
      return res.status(400).json({ message: "Enter a valid 10-digit account number" });
    }

    if (typeof bankCode !== "string" || !bankCode.trim() || bankCode.length > 10) {
      return res.status(400).json({ message: "Select a bank" });
    }

    const cleanBankCode = bankCode.trim();

    const seller = await Seller.findById(req.seller._id);

    if (!seller) {
      return res.status(404).json({ message: "Seller not found" });
    }

    // the password is checked first, so someone without it learns nothing else
    const isMatch = await bcrypt.compare(password, seller.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Your password is incorrect" });
    }

    // sellers who are not verified yet use the Verify account step on the dashboard
    if (
      seller.subaccountVerified !== true ||
      seller.onboardingStatus !== "completed" ||
      !seller.escrowPayMerchantRef
    ) {
      return res.status(400).json({ message: "Please verify your account from the dashboard first." });
    }

    if (
      seller.bankDetails &&
      seller.bankDetails.accountNumber === accountNumber &&
      seller.bankDetails.bankCode === cleanBankCode
    ) {
      return res.status(400).json({ message: "This is already your payout account." });
    }

    // one change a day: slows down anyone who gets into an account
    if (
      seller.bankChangedAt &&
      Date.now() - seller.bankChangedAt.getTime() < BANK_CHANGE_WAIT_HOURS * 60 * 60 * 1000
    ) {
      return res.status(429).json({
        message: "You changed your bank account recently. Please try again tomorrow.",
      });
    }

    // money that is paid but not settled yet must not move to a new account mid-way
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const moneyInFlight = await Conversation.exists({
      sellerId: seller._id,
      $or: [
        { escrowStatus: { $in: ["held", "disputed"] } },
        { releaseRetryPending: true },
        { releasedAt: { $gte: dayAgo } },
      ],
    });

    if (moneyInFlight) {
      return res.status(400).json({
        message: "You have orders that are paid but not settled yet. You can change your bank account once they are settled.",
      });
    }

    const resolved = await resolveBankAccount({ bankCode: cleanBankCode, accountNumber });
    const resolvedData = resolved.data && resolved.data.data;

    if (!resolved.ok || !resolvedData || resolvedData.status !== "verified") {
      return res.status(400).json({
        message: "Bank account could not be verified. Check the account number and bank.",
      });
    }

    const payoutResult = await createPayoutAccount({
      ownerType: "party",
      ownerId: seller.escrowPayMerchantRef,
      bankCode: cleanBankCode,
      accountNumber,
      isDefault: true,
    });
    const payoutData = payoutResult.data && payoutResult.data.data;
    const failCode = payoutResult.data && payoutResult.data.detail && payoutResult.data.detail.code;

    if (payoutResult.status === 409) {
      return res.status(409).json({
        message: "This bank account is already linked to another MoonStore store. Use a different account or contact MoonStore support.",
      });
    }

    if (payoutResult.status === 422 && failCode === "account_name_mismatch") {
      return res.status(422).json({
        message: "The account name does not match the name on your NIN. Use a bank account in your own name.",
      });
    }

    if (
      !payoutResult.ok ||
      !payoutData ||
      !payoutData.id ||
      payoutData.status !== "verified" ||
      payoutData.payout_eligible !== true
    ) {
      console.error("Change bank failed:", payoutResult.status, failCode || "");
      return res.status(500).json({
        message: "We couldn't set up this bank account right now. Please try again shortly.",
      });
    }

    const cleanBankName = typeof bankName === "string" ? bankName.slice(0, 80) : "";

    seller.bankDetails = {
      accountNumber,
      bankCode: cleanBankCode,
      bankName: cleanBankName,
      accountName: resolvedData.account_name,
    };
    seller.payoutAccountId = payoutData.id;
    seller.bankChangedAt = new Date();
    await seller.save();

    // the seller is told, in case it was not them
    sendBankChangedEmail(seller.email, seller.businessName, cleanBankName, accountNumber.slice(-4));

    const updated = await Seller.findById(seller._id).select(SAFE_SELECT);

    res.json({ message: "Your payout account is updated.", seller: updated });
  } catch (err) {
    console.error("Bank account error:", err.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

module.exports = { deleteSeller, changePassword, getMe, updateDeliveryOptions, retryPayoutSetup, changeBankAccount };