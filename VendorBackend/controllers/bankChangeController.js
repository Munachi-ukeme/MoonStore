const crypto = require("crypto");
const Seller = require("../models/Seller");
const BankChangeRequest = require("../models/BankChangeRequest");
const { createPayoutAccount } = require("../utils/escrowpay");
const { sendBankChangedEmail } = require("../utils/mailer");
const { buildBankDetails, decryptValue } = require("../utils/bankDetails");
const { getBankChangeBlock } = require("../utils/bankChangeRules");

// POST /api/bank-change/confirm   body: { token }   (no login: the emailed token is the proof)
const confirmBankChange = async (req, res) => {
    try {
        const token = req.body && typeof req.body.token === "string" ? req.body.token : "";
        if (!/^[a-f0-9]{64}$/.test(token)) {
            return res.status(400).json({ message: "This link is not valid." });
        }

        // taking the request out of the database is what makes the link work only once
        const request = await BankChangeRequest.findOneAndDelete({
            tokenHash: crypto.createHash("sha256").update(token).digest("hex"),
            expiresAt: { $gt: new Date() },
        });

        if (!request) {
            return res.status(400).json({ message: "This link has expired or was already used. Start the change again from Settings." });
        }

        const seller = await Seller.findById(request.sellerId);

        if (!seller || seller.subaccountVerified !== true || seller.onboardingStatus !== "completed" || !seller.escrowPayMerchantRef) {
            return res.status(400).json({ message: "This account cannot change its payout account right now." });
        }

        // things may have changed since the email was sent
        const block = await getBankChangeBlock(seller);
        if (block) {
            return res.status(block.status).json({ message: block.message });
        }

        const accountNumber = decryptValue(request.encryptedAccountNumber);

        const payoutResult = await createPayoutAccount({
            ownerType: "party",
            ownerId: seller.escrowPayMerchantRef,
            bankCode: request.bankCode,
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

        if (!payoutResult.ok || !payoutData || !payoutData.id || payoutData.status !== "verified" || payoutData.payout_eligible !== true) {
            console.error("Confirm bank change failed:", payoutResult.status, failCode || "");
            return res.status(500).json({ message: "We couldn't set up this bank account right now. Please start again shortly." });
        }

        seller.bankDetails = buildBankDetails({
            accountNumber,
            bankCode: request.bankCode,
            bankName: request.bankName,
            accountName: request.accountName,
        });
        seller.payoutAccountId = payoutData.id;
        seller.bankChangedAt = new Date();
        await seller.save();

        // a receipt, in case it was not the seller
        sendBankChangedEmail(seller.email, seller.businessName, request.bankName, accountNumber.slice(-4));

        res.json({ message: "Your payout account is updated." });
    } catch (err) {
        console.error("Confirm bank change error:", err.message);
        res.status(500).json({ message: "Something went wrong. Please try again." });
    }
};

module.exports = { confirmBankChange };