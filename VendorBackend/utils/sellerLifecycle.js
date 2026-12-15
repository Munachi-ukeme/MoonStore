const Product = require("../models/Product");
const Category = require("../models/Category");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const Analytics = require("../models/Analytics");
const OrderReview = require("../models/OrderReview");
const SellerEvent = require("../models/SellerEvent");
const { cloudinary } = require("../middleware/upload"); 

// "https://res.cloudinary.com/x/image/upload/v123/moonstore/abc.jpg" -> "moonstore/abc"
const publicIdFromUrl = (url) => {
  if (typeof url !== "string") return null;
  const match = url.match(/\/upload\/(?:v\d+\/)?(.+)\.[a-zA-Z0-9]+$/);
  return match ? match[1] : null;
};

// removes photos from Cloudinary, 100 at a time. A failure here never blocks the account deletion
const deleteCloudinaryImages = async (urls) => {
  const ids = urls.map(publicIdFromUrl).filter(Boolean);

  for (let i = 0; i < ids.length; i += 100) {
    try {
      await cloudinary.api.delete_resources(ids.slice(i, i + 100));
    } catch (err) {
      console.error("Cloudinary cleanup failed:", err.message);
    }
  }
};

// the one place that removes a seller and everything that belongs to them.
// The seller, the admin and the inactivity job all use it, so they can never drift apart.
// Callers must first check that no money is held in escrow.
const deleteSellerData = async (seller) => {
  const products = await Product.find({ sellerId: seller._id }).select("images");
  const imageUrls = [seller.logo, seller.bannerImage];
  products.forEach((product) => imageUrls.push(...product.images));

  const conversations = await Conversation.find({ sellerId: seller._id }).select("_id");
  const conversationIds = conversations.map((c) => c._id);

  await Message.deleteMany({ conversationId: { $in: conversationIds } });
  await Conversation.deleteMany({ sellerId: seller._id });

  await Product.deleteMany({ sellerId: seller._id });
  await Category.deleteMany({ sellerId: seller._id });
  await Analytics.deleteMany({ sellerId: seller._id });
  await OrderReview.deleteMany({ sellerId: seller._id });
  await seller.deleteOne();

  await deleteCloudinaryImages(imageUrls);
};

// writes one line in the seller events log. A failure here must never undo what already happened
const recordSellerEvent = async (seller, type, source) => {
  try {
    await SellerEvent.create({
      sellerId: seller._id,
      type,
      source,
      signedUpAt: seller.createdAt,
    });
  } catch (err) {
    console.error("Seller event not saved:", err.message);
  }
};

module.exports = { deleteSellerData, recordSellerEvent };