const crypto = require("crypto");

// the one admin login lives here, so both the admin routes and the live socket can check it
let activeToken = null;
let expiresAt = 0;

const createAdminToken = () => {
    activeToken = crypto.randomBytes(32).toString("hex");
    expiresAt = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
    return activeToken;
};

const clearAdminToken = () => {
    activeToken = null;
    expiresAt = 0;
};

// true while an admin is logged in and the login has not expired
const hasActiveAdminSession = () => !!activeToken && Date.now() <= expiresAt;

// true only for the current admin token, compared in constant time
const isValidAdminToken = (token) => {
    if (!hasActiveAdminSession()) return false;
    if (typeof token !== "string" || token.length !== activeToken.length) return false;

    return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(activeToken));
};

module.exports = { createAdminToken, clearAdminToken, hasActiveAdminSession, isValidAdminToken };