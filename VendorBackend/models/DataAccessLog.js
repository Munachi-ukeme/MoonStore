const mongoose = require("mongoose");

// who exported or removed someone's data, and when. It never holds the person's email or details
const dataAccessLogSchema = new mongoose.Schema(
    {
        action: { type: String, enum: ["export_buyer", "export_seller", "anonymise_buyer"], required: true },
        // a short fingerprint of the email (not the email itself) or the seller id
        subjectRef: { type: String, required: true },
    },
    { timestamps: { createdAt: true, updatedAt: false } }
);

module.exports = mongoose.model("DataAccessLog", dataAccessLogSchema);