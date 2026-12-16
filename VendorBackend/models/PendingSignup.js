const mongoose = require("mongoose");

// A signup waiting for the seller to click the email link.
// The link carries only a random code; we keep just its hash here.
// MongoDB deletes the record by itself when expiresAt passes.
const pendingSignupSchema = new mongoose.Schema({
    email: { type: String, required: true, unique: true },
    tokenHash: { type: String, required: true, unique: true },
    businessName: { type: String, required: true },
    hashedPassword: { type: String, required: true },
    whatsappNumber: { type: String, required: true },
    howHeardAboutUs: { type: String, required: true },
    howHeardAboutUsOther: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
});

module.exports = mongoose.model("PendingSignup", pendingSignupSchema);