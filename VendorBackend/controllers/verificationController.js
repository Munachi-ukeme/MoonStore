const { onboardParty, createPayoutAccount, resolveBankAccount, findPartyByExternalReference} = require("../utils/escrowpay");
const { describeOnboardingError } = require("../utils/escrowErrors");
const { sendAdminAlertEmail } = require("../utils/mailer");
const Seller = require("../models/Seller");
const Product = require("../models/Product");
const { buildBankDetails } = require("../utils/bankDetails");
const {
  MIN_PRODUCTS_TO_VERIFY,
  MAX_VERIFY_ATTEMPTS_PER_DAY,
} = require("../utils/storeStatus");

const lagosToday = () => new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10);

const sellerPayload = (seller) => ({
  id: seller._id,
  businessName: seller.businessName,
  email: seller.email,
  slug: seller.slug,
  isActive: seller.isActive,
  // the full account number and the fingerprint are never sent to the browser
  bankDetails: seller.bankDetails
    ? {
        accountName: seller.bankDetails.accountName,
        bankName: seller.bankDetails.bankName,
        accountNumberLast4: seller.bankDetails.accountNumberLast4,
      }
    : null,
  subaccountVerified: seller.subaccountVerified,
  onboardingStatus: seller.onboardingStatus,
  deliveryOptions: seller.deliveryOptions,
});

// GET /api/verification/status   (seller only)
const getVerificationStatus = async (req, res) => {
  try {
    const seller = await Seller.findById(req.seller._id).select(
      "subaccountVerified onboardingStatus escrowPayMerchantRef verifyAttempts verifyAttemptsDate"
    );
    if (!seller) {
      return res.status(404).json({ message: "Account not found" });
    }

    const productCount = await Product.countDocuments({ sellerId: seller._id });
    const verified = seller.subaccountVerified === true && seller.onboardingStatus === "completed";
    const identityDone = !!seller.escrowPayMerchantRef;
    const usedToday = seller.verifyAttemptsDate === lagosToday() ? seller.verifyAttempts : 0;

    res.json({
      verified,
      identityDone, // true = NIN already checked, only the bank payout step is left
      productCount,
      minProducts: MIN_PRODUCTS_TO_VERIFY,
      attemptsLeft: Math.max(0, MAX_VERIFY_ATTEMPTS_PER_DAY - usedToday),
    });
  } catch (error) {
    console.error("Verification status error:", error.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

// POST /api/verification/start   (seller only)
// body: { identifier, dateOfBirth, consent, bankDetails: { accountNumber, bankCode, bankName } }
const startVerification = async (req, res) => {
  try {
    const seller = await Seller.findById(req.seller._id);
    if (!seller) {
      return res.status(404).json({ message: "Account not found" });
    }

    if (seller.subaccountVerified === true && seller.onboardingStatus === "completed") {
      return res.status(400).json({ message: "Your account is already verified." });
    }

    // rule: enough products first
    const productCount = await Product.countDocuments({ sellerId: seller._id });
    if (productCount < MIN_PRODUCTS_TO_VERIFY) {
      return res.status(400).json({
        message: `Add at least ${MIN_PRODUCTS_TO_VERIFY} products before verifying your account. You have ${productCount}.`,
      });
    }

    const { identifier, dateOfBirth, consent, bankDetails } = req.body;

    const identityDone = !!seller.escrowPayMerchantRef;

    // NIN, date of birth and consent are needed only if the identity was not checked before
    if (!identityDone) {
      if (typeof identifier !== "string" || !/^\d{11}$/.test(identifier.trim())) {
        return res.status(400).json({ message: "Enter your 11-digit NIN" });
      }
      if (
        typeof dateOfBirth !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth) ||
        Number.isNaN(new Date(dateOfBirth).getTime()) ||
        new Date(dateOfBirth) > new Date()
      ) {
        return res.status(400).json({ message: "Enter a valid date of birth" });
      }
      if (consent !== true) {
        return res.status(400).json({ message: "You must agree to identity verification to continue" });
      }
    }

    if (
      !bankDetails ||
      typeof bankDetails.accountNumber !== "string" ||
      !/^\d{10}$/.test(bankDetails.accountNumber) ||
      typeof bankDetails.bankCode !== "string" ||
      !bankDetails.bankCode.trim()
    ) {
      return res.status(400).json({ message: "Select your bank and enter a valid 10-digit account number." });
    }

    const bankCode = bankDetails.bankCode.trim();

    // the account name always comes from EscrowPay, never from the browser
    const resolved = await resolveBankAccount({ bankCode, accountNumber: bankDetails.accountNumber });
    const resolvedData = resolved.data && resolved.data.data;

    if (!resolved.ok || !resolvedData || resolvedData.status !== "verified") {
      return res.status(400).json({
        message: "Bank account could not be verified. Check the account number and bank.",
      });
    }

    let partyId = seller.escrowPayMerchantRef;

    if (!identityDone) {
      // count the attempt BEFORE the paid check, in one safe database step
      const today = lagosToday();
      let counted = await Seller.findOneAndUpdate(
        { _id: seller._id, verifyAttemptsDate: today, verifyAttempts: { $lt: MAX_VERIFY_ATTEMPTS_PER_DAY } },
        { $inc: { verifyAttempts: 1 } },
        { new: true }
      );
      if (!counted) {
        counted = await Seller.findOneAndUpdate(
          { _id: seller._id, verifyAttemptsDate: { $ne: today } },
          { $set: { verifyAttemptsDate: today, verifyAttempts: 1 } },
          { new: true }
        );
      }
      if (!counted) {
        return res.status(429).json({
          message: "You have used all verification tries for today. Please try again tomorrow or contact MoonStore support on WhatsApp.",
        });
      }

      const onboardResult = await onboardParty({
        type: "nin",
        identifier: identifier.trim(),
        dateOfBirth,
        consent: true,
        email: seller.email,
        externalReference: seller._id.toString(),
      });

      let onboardData = onboardResult.data && onboardResult.data.data;

      // if the NIN check passed earlier but we never saved it (a crash), EscrowPay answers 409.
      // The person is found again by our own seller id, so the seller is not stuck and not charged again.
      if (!onboardResult.ok && onboardResult.status === 409) {
        const existingParty = await findPartyByExternalReference(seller._id.toString());
        if (existingParty && existingParty.id) {
          onboardData = {
            party: { id: existingParty.id },
            identity: { verification_status: "verified" },
          };
          onboardResult.ok = true;
        }
      }

      if (!onboardResult.ok) {
        const failure = describeOnboardingError(onboardResult.data);

        if (failure.alertAdmin) {
          sendAdminAlertEmail(
            "EscrowPay verification could not run",
            "A seller verification failed because the EscrowPay wallet could not cover the verification fee. Please top up the wallet."
          ).catch((err) => console.error("Admin alert email error:", err.message));
        }

        return res.status(failure.status).json({ message: failure.message });
      }

      const partyData = onboardData;

      if (
        !partyData ||
        !partyData.party ||
        !partyData.identity ||
        partyData.identity.verification_status !== "verified"
      ) {
        return res.status(422).json({
          message: "We couldn't verify your details. Please contact MoonStore support.",
        });
      }

      partyId = partyData.party.id;

      // save at once: if the bank step fails below, the seller never pays for the NIN check again
      seller.escrowPayMerchantRef = partyId;
      await seller.save();
    }

    seller.bankDetails = buildBankDetails({
      accountNumber: bankDetails.accountNumber,
      bankCode,
      bankName: typeof bankDetails.bankName === "string" ? bankDetails.bankName.slice(0, 80) : "",
      accountName: resolvedData.account_name,
    });
    await seller.save();

    const payoutResult = await createPayoutAccount({
      ownerType: "party",
      ownerId: partyId,
      bankCode,
      accountNumber: bankDetails.accountNumber,
      isDefault: true,
    });
    const payoutData = payoutResult.data && payoutResult.data.data;

    if (
      payoutResult.ok &&
      payoutData &&
      payoutData.id &&
      payoutData.status === "verified" &&
      payoutData.payout_eligible === true
    ) {
      seller.payoutAccountId = payoutData.id;
      seller.onboardingStatus = "completed";
      seller.subaccountVerified = true;
      await seller.save();

      return res.json({
        verified: true,
        message: "Your account is verified. Your store is now open to buyers.",
        seller: sellerPayload(seller),
      });
    }

    const failCode = payoutResult.data && payoutResult.data.detail && payoutResult.data.detail.code;
    console.error("Verification payout setup failed:", payoutResult.status, failCode || "");

    let notice = "Your identity is verified, but we could not finish your bank setup. Please try again, or contact MoonStore support.";
    if (payoutResult.status === 409) {
      notice = "This bank account is already linked to another MoonStore store. Use a different account or contact MoonStore support.";
    } else if (payoutResult.status === 422 && failCode === "account_name_mismatch") {
      notice = "The account name does not match the name on your NIN. Use a bank account in your own name.";
    }

    // identity is saved, so the next try skips the NIN step and costs nothing
    return res.status(200).json({
      verified: false,
      identityDone: true,
      message: notice,
      seller: sellerPayload(seller),
    });
  } catch (error) {
    console.error("Start verification error:", error.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

module.exports = { getVerificationStatus, startVerification };