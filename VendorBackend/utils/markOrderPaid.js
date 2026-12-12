const { SHIP_DEADLINE_HOURS } = require("./orderConfig");

const markOrderPaid = async ({ conversation, reference }) => {
    const Conversation = require("../models/Conversation");
    const Message = require("../models/Message");
    const Product = require("../models/Product");
    const Seller = require("../models/Seller");
    const Transaction = require("../models/Transaction");
    const { getIO } = require("./socket");
    const { sendLowStockEmail } = require("./mailer");
    const { getQuantityEntries } = require("./quantities");
    const { generateParcelCode } = require("./parcelCode");
    const { notifyOrderPaid } = require("./orderNotifications");

    if (conversation.status === "paid") return;

    // claim the order in one database step, so the webhook and the page check
    // can never both process the same payment (double stock removal, double records)
    const claim = await Conversation.updateOne(
        { _id: conversation._id, status: { $ne: "paid" } },
        { $set: { status: "paid" } }
    );
    const claimedCount = claim.modifiedCount !== undefined ? claim.modifiedCount : claim.nModified;
    if (claimedCount !== 1) return;

    const sellerId = conversation.sellerId._id || conversation.sellerId;

    const realPrice = conversation.amount;
    const platformFeeAmount = Math.round((realPrice * conversation.marketplaceCommissionBps) / 10000);

    conversation.status = "paid";
    conversation.escrowStatus = "held";
    conversation.orderStage = "payment_held";
    conversation.paidAt = new Date();
    conversation.shipDeadlineAt = new Date(Date.now() + SHIP_DEADLINE_HOURS * 60 * 60 * 1000);
    // the seller writes this code on the parcel; the buyer sees it only after the order is shipped
    if (!conversation.deliveryPin) {
        conversation.deliveryPin = generateParcelCode();
    }
    await conversation.save();

    const seller = await Seller.findById(sellerId);

    await Transaction.create({
        sellerId,
        type: "order",
        amount: realPrice,
        platformFee: platformFeeAmount,
        reference,
        productIds: conversation.productIds,
        buyerEmail: conversation.buyerEmail,
        buyerSessionId: conversation.buyerSessionId,
        conversationId: conversation._id,
    });

    try {
        for (const [productId, quantityOrdered] of getQuantityEntries(conversation.productQuantities)) {
            // take the stock off in one database step so two orders at once cannot overwrite each other
            const product = await Product.findOneAndUpdate(
                { _id: productId, stockCount: { $ne: null } },
                { $inc: { stockCount: -quantityOrdered } },
                { new: true }
            );

            if (!product) continue;

            if (product.stockCount < 0) product.stockCount = 0;
            product.inStock = product.stockCount > 0;

            if (product.stockCount <= 5 && !product.lowStockNotified && seller) {
                sendLowStockEmail(seller.email, seller.businessName, product.name, product.stockCount)
                    .catch((err) => console.error("Low stock email error:", err.message));
                product.lowStockNotified = true;
            } else if (product.stockCount > 5) {
                product.lowStockNotified = false;
            }

            await product.save();
        }
    } catch (err) {
        console.error("Stock decrement failed:", err.message);
    }

    const products = await Product.find({ _id: { $in: conversation.productIds } });

    const productLinks = seller
        ? products.map((p) => `[product]${seller.slug}/${p.slug}|${p.name}[/product]`).join(", ")
        : "";

    await Message.create({
        conversationId: conversation._id,
        sender: "system",
        content: `✅ Payment received and secured. The seller has ${SHIP_DEADLINE_HOURS} hours to ship your order. Once you receive ${productLinks}, come back to this chat and tap this product link to leave a review.`,
    });

    // email and SMS to the seller, email to the buyer; a failure here never stops the order
    notifyOrderPaid(conversation, products.map((p) => p.name));

    try {
        getIO().to(conversation._id.toString()).emit("conversation_paid", {
            conversationId: conversation._id,
        });
    } catch (err) {
        console.error("Socket emit error:", err.message);
    }
};

module.exports = { markOrderPaid };