const mongoose = require("mongoose");

// a bank account change that is waiting for the seller to confirm by email.
// It deletes itself after an hour
const bankChangeRequestSchema = new mongoose.Schema(
    {
        sellerId: { type: mongoose.Schema.Types.ObjectId, ref: "Seller", required: true, index: true },
        // only a fingerprint of the emailed token is saved
        tokenHash: { type: String, required: true, unique: true },
        // the new account number, scrambled until the seller confirms
        encryptedAccountNumber: { type: String, required: true },
        bankCode: { type: String, required: true },
        bankName: { type: String, default: "" },
        accountName: { type: String, required: true },
        expiresAt: { type: Date, required: true, index: { expires: 0 } },
    },
    { timestamps: true }
);

module.exports = mongoose.model("BankChangeRequest", bankChangeRequestSchema);