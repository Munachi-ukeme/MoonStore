const crypto = require("crypto");
const mongoose = require("mongoose");
const Buyer = require("../models/Buyer");
const BuyerLoginToken = require("../models/BuyerLoginToken");
const { isValidSessionId, addTrustedSessions } = require("../utils/buyerTrust");
const { resend, escapeHtml } = require("../utils/mailer");

const CODE_LIFETIME_MS = 10 * 60 * 1000;
const RESEND_AFTER_MS = 60 * 1000;
const MAX_WRONG_TRIES = 5;

const GENERIC_REPLY = { message: "If we have orders for that email, a code has been sent to it." };
const WRONG_CODE = { error: "That code is wrong or has expired. Please request a new one." };

// the code is scrambled with a server secret before it is saved, so a copy of the database cannot show it
const scramble = (tokenId, code) =>
    crypto.createHmac("sha256", process.env.JWT_SECRET).update(`${tokenId}:${code}`).digest("hex");

const sendCodeEmail = async (to, code) => {
    try {
        await resend.emails.send({
            from: "MoonStore <noreply@moonstore.ng>",
            to,
            subject: "Your MoonStore code",
            html: `<div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
                <h2 style="color:#6d28d9;">Your MoonStore code</h2>
                <p>Type this code in the MoonStore app to see your orders:</p>
                <p style="font-size:32px;font-weight:bold;letter-spacing:6px;">${escapeHtml(code)}</p>
                <p>It works for 10 minutes. If you did not ask for it, ignore this email and nobody gets access.</p>
            </div>`,
        });
    } catch (err) {
        console.error("Login code email error:", err.message);
    }
};

// POST /api/buyer-code/request
// always gives the same answer, so nobody can test which emails have orders
const requestLoginCode = async (req, res) => {
    try {
        const { email } = req.body;

        if (typeof email !== "string" || !email.includes("@") || email.length > 120) {
            return res.json(GENERIC_REPLY);
        }

        const buyer = await Buyer.findOne({ email: email.toLowerCase().trim() });

        const hasSomethingToAccess =
            buyer && (buyer.identityVerificationStatus === "verified" || buyer.trustedSessionIds.length > 0);

        if (!hasSomethingToAccess) return res.json(GENERIC_REPLY);

        const recent = await BuyerLoginToken.findOne({
            buyerId: buyer._id,
            purpose: "code",
            createdAt: { $gt: new Date(Date.now() - RESEND_AFTER_MS) },
        });

        if (recent) return res.json(GENERIC_REPLY);

        // an older code stops working the moment a new one is asked for
        await BuyerLoginToken.updateMany(
            { buyerId: buyer._id, purpose: "code", usedAt: null },
            { $set: { usedAt: new Date() } }
        );

        const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
        const tokenId = new mongoose.Types.ObjectId();

        await BuyerLoginToken.create({
            _id: tokenId,
            buyerId: buyer._id,
            tokenHash: crypto.randomBytes(32).toString("hex"),
            purpose: "code",
            codeHash: scramble(tokenId, code),
            expiresAt: new Date(Date.now() + CODE_LIFETIME_MS),
        });

        sendCodeEmail(buyer.email, code);

        res.json(GENERIC_REPLY);
    } catch (err) {
        console.error("requestLoginCode error:", err.message);
        res.status(500).json({ error: "Something went wrong. Please try again." });
    }
};

// POST /api/buyer-code/verify
// body: { email, code, sessionId }. The right code makes this phone or browser trusted
const verifyLoginCode = async (req, res) => {
    try {
        const { email, code, sessionId } = req.body;

        if (
            typeof email !== "string" ||
            email.length > 120 ||
            typeof code !== "string" ||
            !/^\d{6}$/.test(code) ||
            !isValidSessionId(sessionId)
        ) {
            return res.status(400).json(WRONG_CODE);
        }

        const buyer = await Buyer.findOne({ email: email.toLowerCase().trim() });
        if (!buyer) return res.status(400).json(WRONG_CODE);

        const latest = await BuyerLoginToken.findOne({
            buyerId: buyer._id,
            purpose: "code",
            usedAt: null,
            expiresAt: { $gt: new Date() },
        }).sort({ createdAt: -1 });

        if (!latest) return res.status(400).json(WRONG_CODE);

        // count this try first, in one step, so many quick guesses cannot all slip through
        const attempt = await BuyerLoginToken.findOneAndUpdate(
            { _id: latest._id, usedAt: null, attempts: { $lt: MAX_WRONG_TRIES } },
            { $inc: { attempts: 1 } },
            { new: true }
        );

        if (!attempt) return res.status(400).json(WRONG_CODE);

        const given = Buffer.from(scramble(attempt._id, code));
        const saved = Buffer.from(attempt.codeHash || "");

        if (given.length !== saved.length || !crypto.timingSafeEqual(given, saved)) {
            return res.status(400).json(WRONG_CODE);
        }

        // the code works once
        const claimed = await BuyerLoginToken.findOneAndUpdate(
            { _id: attempt._id, usedAt: null },
            { $set: { usedAt: new Date() } },
            { new: true }
        );

        if (!claimed) return res.status(400).json(WRONG_CODE);

        addTrustedSessions(buyer, [sessionId]);
        await buyer.save();

        res.json({ email: buyer.email, sessionIds: buyer.trustedSessionIds });
    } catch (err) {
        console.error("verifyLoginCode error:", err.message);
        res.status(500).json({ error: "Something went wrong. Please try again." });
    }
};

module.exports = { requestLoginCode, verifyLoginCode };