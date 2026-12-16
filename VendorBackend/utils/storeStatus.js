const jwt = require("jsonwebtoken");

// how many products a seller needs before they can verify (one number, change it here)
const MIN_PRODUCTS_TO_VERIFY = 5;

// every NIN check costs money, so a seller gets only a few tries a day
const MAX_VERIFY_ATTEMPTS_PER_DAY = 3;

// a store is open to buyers only after identity + payout setup are both done
const isStoreOpen = (seller) =>
  !!seller &&
  seller.subaccountVerified === true &&
  seller.onboardingStatus === "completed" &&
  !!seller.escrowPayMerchantRef;

// lets a logged-in seller preview their OWN store before it opens.
// returns true only when the Bearer token belongs to this exact seller.
const isOwnerPreview = (req, seller) => {
  try {
    const header = req.headers.authorization;
    if (typeof header !== "string" || !header.startsWith("Bearer ")) return false;
    const decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);
    return !!decoded && String(decoded.id) === String(seller._id);
  } catch (err) {
    return false;
  }
};

module.exports = {
  MIN_PRODUCTS_TO_VERIFY,
  MAX_VERIFY_ATTEMPTS_PER_DAY,
  isStoreOpen,
  isOwnerPreview,
};