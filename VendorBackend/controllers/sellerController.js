const Seller = require("../models/Seller");
const ExitSurvey = require("../models/ExitSurvey");
const bcrypt = require("bcryptjs");
const Conversation = require("../models/Conversation");
const { EXIT_REASONS } = require("../utils/exitReasons");
const crypto = require("crypto");
const { resolveBankAccount } = require("../utils/escrowpay");
const { isSameAccount, encryptValue } = require("../utils/bankDetails");
const { getBankChangeBlock } = require("../utils/bankChangeRules");
const { sendBankChangeConfirmEmail } = require("../utils/bankChangeMail");
const BankChangeRequest = require("../models/BankChangeRequest");

// fields the browser must never receive
const SAFE_SELECT = "-password -resetPasswordToken -resetPasswordExpires -escrowPayMerchantRef -payoutAccountId -buyerEmails -bankDetails.accountNumberHash";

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



const CONFIRM_LINK_MINUTES = 60;

// STEP 1 of changing the payout account of an already verified seller: password and checks.
// Nothing changes yet. The seller gets an email and the change happens when they confirm it
// (see bankChangeController)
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

    // the fingerprint is hidden by default, so it is asked for here to compare accounts
    const seller = await Seller.findById(req.seller._id).select("+bankDetails.accountNumberHash");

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

    if (isSameAccount(seller.bankDetails, cleanBankCode, accountNumber)) {
      return res.status(400).json({ message: "This is already your payout account." });
    }

    const block = await getBankChangeBlock(seller);
    if (block) {
      return res.status(block.status).json({ message: block.message });
    }

    // a new email cannot be asked for every few seconds
    const justAsked = await BankChangeRequest.exists({ sellerId: seller._id, createdAt: { $gt: new Date(Date.now() - 60 * 1000) } });
    if (justAsked) {
      return res.status(429).json({ message: "We just sent you a confirmation email. Please wait a minute before asking again." });
    }

    const resolved = await resolveBankAccount({ bankCode: cleanBankCode, accountNumber });
    const resolvedData = resolved.data && resolved.data.data;

    if (!resolved.ok || !resolvedData || resolvedData.status !== "verified") {
      return res.status(400).json({
        message: "Bank account could not be verified. Check the account number and bank.",
      });
    }

    const cleanBankName = typeof bankName === "string" ? bankName.slice(0, 80) : "";

    // only one change can wait at a time. The newest one replaces the older one
    const token = crypto.randomBytes(32).toString("hex");
    await BankChangeRequest.deleteMany({ sellerId: seller._id });
    await BankChangeRequest.create({
      sellerId: seller._id,
      tokenHash: crypto.createHash("sha256").update(token).digest("hex"),
      encryptedAccountNumber: encryptValue(accountNumber),
      bankCode: cleanBankCode,
      bankName: cleanBankName,
      accountName: resolvedData.account_name,
      expiresAt: new Date(Date.now() + CONFIRM_LINK_MINUTES * 60 * 1000),
    });

    // the token sits after the # so it is never sent to a server or kept in a log
    const link = `${process.env.FRONTEND_URL}/confirm-bank-change#token=${token}`;
    const sent = await sendBankChangeConfirmEmail(seller.email, seller.businessName, cleanBankName, accountNumber.slice(-4), link);

    if (!sent) {
      await BankChangeRequest.deleteMany({ sellerId: seller._id });
      return res.status(500).json({ message: "We couldn't send the confirmation email. Please try again shortly." });
    }

    res.json({ message: "We sent a confirmation email to your address. Your payout account changes when you confirm it. The link works for 1 hour." });
  } catch (err) {
    console.error("Bank account error:", err.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

module.exports = { deleteSeller, changePassword, getMe, updateDeliveryOptions, changeBankAccount };