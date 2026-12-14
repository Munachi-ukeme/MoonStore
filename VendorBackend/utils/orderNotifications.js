const Seller = require("../models/Seller");
const { sendSms } = require("./termii");
const { resend, escapeHtml } = require("./mailer");
const { DISPUTE_WINDOW_HOURS, SHIP_DEADLINE_HOURS } = require("./orderConfig");

const FOOTER = `<p style="color:#9ca3af;font-size:12px;margin-top:24px;">MoonStore — Buy with Greater Confidence. Sell with Less Stress.</p>`;

const buttonHtml = (link, label) =>
    `<a href="${link}" style="display:inline-block;padding:10px 20px;background:#6d28d9;color:#fff;border-radius:8px;text-decoration:none;font-weight:bold;">${label}</a>`;

const sendEmail = async (to, subject, bodyHtml) => {
    if (!to) return;

    try {
        await resend.emails.send({
            from: "MoonStore <noreply@moonstore.ng>",
            to,
            subject,
            html: `<div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">${bodyHtml}${FOOTER}</div>`,
        });
    } catch (err) {
        console.error("Order email error:", err.message);
    }
};

const sendText = (to, message) => {
    if (!to) return;

    sendSms({ to, message }).catch((err) => console.error("Order SMS error:", err.message));
};

const loadSeller = async (conversation) => {
    const sellerId = conversation.sellerId && conversation.sellerId._id ? conversation.sellerId._id : conversation.sellerId;
    return Seller.findById(sellerId).select("email businessName phoneNumber whatsappNumber");
};

const sellerPhone = (seller) => seller.phoneNumber || seller.whatsappNumber;
const shortName = (name) => String(name || "the store").slice(0, 25);

// the buyer paid: tell the seller (email + SMS) and the buyer (email)
const notifyOrderPaid = async (conversation, productNames) => {
    try {
        const seller = await loadSeller(conversation);
        if (!seller) return;

        const names = (productNames || []).slice(0, 5).map((name) => `<li>${escapeHtml(name)}</li>`).join("");

        await sendEmail(
            seller.email,
            `New paid order on ${seller.businessName}`,
            `<h2 style="color:#6d28d9;">You have a new paid order 🎉</h2>
             <p>The buyer has paid and the money is held safely. Ship within ${SHIP_DEADLINE_HOURS} hours, or the buyer is refunded.</p>
             <ul style="padding-left:20px;">${names}</ul>
             ${buttonHtml(`${process.env.FRONTEND_URL}/dashboard/inbox`, "Open Order")}`
        );

        sendText(
            sellerPhone(seller),
            `MoonStore: you have a new PAID order. Ship within ${SHIP_DEADLINE_HOURS} hours. Open moonstore.ng/dashboard`
        );

        await sendEmail(
            conversation.buyerEmail,
            `Payment received for your order from ${seller.businessName}`,
            `<h2 style="color:#6d28d9;">Payment received ✅</h2>
             <p>Your payment is held safely by our banking partner. The seller has ${SHIP_DEADLINE_HOURS} hours to ship, or you are refunded.</p>
             ${buttonHtml(`${process.env.FRONTEND_URL}/my-orders`, "Open My Orders")}`
        );
    } catch (err) {
        console.error("notifyOrderPaid failed:", err.message);
    }
};

// the buyer confirmed delivery: both sides are told, and the dispute window starts
const notifyDeliveryConfirmed = async (conversation) => {
    try {
        const seller = await loadSeller(conversation);
        if (!seller) return;

        await sendEmail(
            conversation.buyerEmail,
            `Delivery confirmed: order from ${seller.businessName}`,
            `<h2 style="color:#6d28d9;">Delivery confirmed ✅</h2>
             <p>You have <strong>${DISPUTE_WINDOW_HOURS} hours</strong> to raise a dispute if something is wrong. After that, the money is released to the seller.</p>
             ${buttonHtml(`${process.env.FRONTEND_URL}/my-orders`, "Open My Orders")}`
        );

        sendText(
            conversation.deliveryPhone,
            `MoonStore: delivery confirmed. You have ${DISPUTE_WINDOW_HOURS} hours to raise a problem, then ${shortName(seller.businessName)} is paid.`
        );

        await sendEmail(
            seller.email,
            "The buyer confirmed delivery",
            `<h2 style="color:#6d28d9;">Delivery confirmed ✅</h2>
             <p>The buyer confirmed delivery. Your money is released in ${DISPUTE_WINDOW_HOURS} hours unless a dispute is raised.</p>
             ${buttonHtml(`${process.env.FRONTEND_URL}/dashboard/inbox`, "Open Order")}`
        );

        sendText(
            sellerPhone(seller),
            `MoonStore: the buyer confirmed delivery. Your payment is released in ${DISPUTE_WINDOW_HOURS} hours unless a dispute is raised.`
        );
    } catch (err) {
        console.error("notifyDeliveryConfirmed failed:", err.message);
    }
};

// the money was released: the seller is always told; the buyer gets a thank-you only when there was no dispute
const notifyMoneyReleased = async (conversation) => {
    try {
        const seller = await loadSeller(conversation);
        if (!seller) return;

        await sendEmail(
            seller.email,
            "Your payment has been released",
            `<h2 style="color:#6d28d9;">Your money has been released 💸</h2>
             <p>The payment for an order has been released and is on its way to your bank account.</p>
             ${buttonHtml(`${process.env.FRONTEND_URL}/dashboard/inbox`, "Open Dashboard")}`
        );

        sendText(
            sellerPhone(seller),
            "MoonStore: your payment for an order has been released and is on its way to your bank account."
        );

        const hadDispute = !!(conversation.dispute && conversation.dispute.raisedAt);
        if (hadDispute) return;

            await sendEmail(
            conversation.buyerEmail,
            `Thank you for shopping with ${seller.businessName}`,
            `<h2 style="color:#6d28d9;">Thank you for shopping with ${escapeHtml(seller.businessName)} 💜</h2>
             <p>Your order is complete. Your payment was held safely by our banking partner until you confirmed your delivery, and only then was it released to the seller. That is how MoonStore protects every order.</p>
             <p>Loved it? Rate the store and what you bought. It takes one minute and helps other buyers.</p>
             ${buttonHtml(`${process.env.FRONTEND_URL}/my-orders`, "Rate My Order")}`
        );

        sendText(
            conversation.deliveryPhone,
            `MoonStore: thank you for shopping with ${shortName(seller.businessName)}! Your order is complete. Rate it in My Orders on moonstore.ng.`
        );

        sendText(
            conversation.deliveryPhone,
            `MoonStore: thank you for shopping with ${shortName(seller.businessName)}! Your order is complete and the seller was paid safely.`
        );
    } catch (err) {
        console.error("notifyMoneyReleased failed:", err.message);
    }
};

module.exports = { notifyOrderPaid, notifyDeliveryConfirmed, notifyMoneyReleased };