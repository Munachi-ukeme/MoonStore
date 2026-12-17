const express = require("express")
const rateLimit = require("express-rate-limit")
const router = express.Router()
const { deleteSeller, changePassword, getMe, updateDeliveryOptions, changeBankAccount } = require("../controllers/sellerController")
const { protect } = require("../middleware/authmiddleware")

const bankChangeLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    keyGenerator: (req) => String(req.seller._id),
    message: { message: "Too many attempts. Please try again in an hour." },
})

router.get("/me", protect, getMe)
router.delete("/account", protect, deleteSeller)
router.put("/change-password", protect, changePassword)
router.put("/delivery-options", protect, updateDeliveryOptions);
router.put("/bank-account", protect, bankChangeLimiter, changeBankAccount);
module.exports = router