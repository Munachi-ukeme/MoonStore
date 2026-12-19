const Conversation = require("../models/Conversation");

const BANK_CHANGE_WAIT_HOURS = 24;

// returns { status, message } when the seller cannot change the bank account right now, otherwise null.
// Checked when the change is asked for, and again when it is confirmed
const getBankChangeBlock = async (seller) => {
    // one change a day: slows down anyone who gets into an account
    if (seller.bankChangedAt && Date.now() - seller.bankChangedAt.getTime() < BANK_CHANGE_WAIT_HOURS * 60 * 60 * 1000) {
        return { status: 429, message: "You changed your bank account recently. Please try again tomorrow." };
    }

    // money that is paid but not settled yet must not move to a new account mid-way
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const moneyInFlight = await Conversation.exists({
        sellerId: seller._id,
        $or: [{ escrowStatus: { $in: ["held", "disputed"] } }, { releaseRetryPending: true }, { releasedAt: { $gte: dayAgo } }],
    });

    if (moneyInFlight) {
        return {
            status: 400,
            message: "You have orders that are paid but not settled yet. You can change your bank account once they are settled.",
        };
    }

    return null;
};

module.exports = { getBankChangeBlock };