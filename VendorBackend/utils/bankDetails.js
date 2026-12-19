const crypto = require("crypto");

// MoonStore never saves a full bank account number. EscrowPay holds the payout account.
// We keep the last 4 digits (to show the seller) and a keyed fingerprint (to tell
// "same account" from "different account"). Without the secret, the fingerprint cannot be reversed.
const fingerprint = (bankCode, accountNumber) =>
    crypto.createHmac("sha256", process.env.JWT_SECRET).update(`bank:${bankCode}:${accountNumber}`).digest("hex");

const buildBankDetails = ({ accountName, accountNumber, bankCode, bankName }) => ({
    accountName,
    bankName,
    bankCode,
    accountNumberLast4: accountNumber.slice(-4),
    accountNumberHash: fingerprint(bankCode, accountNumber),
});

// bankDetails must have been loaded with +bankDetails.accountNumberHash
const isSameAccount = (bankDetails, bankCode, accountNumber) =>
    !!bankDetails &&
    !!bankDetails.accountNumberHash &&
    bankDetails.bankCode === bankCode &&
    bankDetails.accountNumberHash === fingerprint(bankCode, accountNumber);

// the account number waits for the seller's email confirmation for up to an hour. It is saved scrambled
// (AES-256-GCM) and only until then. The key comes from the server secret
const encryptionKey = () => crypto.createHash("sha256").update(`bank-change:${process.env.JWT_SECRET}`).digest();

const encryptValue = (text) => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
    const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
    return [iv.toString("hex"), cipher.getAuthTag().toString("hex"), data.toString("hex")].join(".");
};

const decryptValue = (packed) => {
    const [iv, tag, data] = packed.split(".").map((part) => Buffer.from(part, "hex"));
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
};

module.exports = { fingerprint, buildBankDetails, isSameAccount, encryptValue, decryptValue };