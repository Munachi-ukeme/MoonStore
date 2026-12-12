
const DISPUTE_WINDOW_HOURS = 24; // after delivery is confirmed, the buyer can raise a dispute for this long
const SHIP_DEADLINE_HOURS = 48; // the seller must mark the order shipped within this time after payment
const UNPAID_EXPIRY_HOURS = 24; // an order not paid within this time expires

module.exports = { DISPUTE_WINDOW_HOURS, SHIP_DEADLINE_HOURS, UNPAID_EXPIRY_HOURS };