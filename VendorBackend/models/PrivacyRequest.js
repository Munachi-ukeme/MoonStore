const mongoose = require("mongoose");

// a person asking what data MoonStore holds about them (or asking for it to be fixed or removed)
const privacyRequestSchema = new mongoose.Schema(
    {
        email: { type: String, required: true, lowercase: true, trim: true, maxlength: 120 },
        role: { type: String, enum: ["buyer", "seller", "other"], default: "buyer" },
        type: { type: String, enum: ["access", "delete", "correct", "stop_marketing", "other"], default: "access" },
        message: { type: String, default: "", maxlength: 1000 },
        status: { type: String, enum: ["new", "in_progress", "done"], default: "new", index: true },
        // what the admin did, for example "export sent" (never paste personal data here)
        note: { type: String, default: "", maxlength: 500 },
        handledAt: { type: Date, default: null },
    },
    { timestamps: true }
);

module.exports = mongoose.model("PrivacyRequest", privacyRequestSchema);