const Seller = require("../models/Seller");
const { resend, escapeHtml } = require("./mailer");
const { DISPUTE_WINDOW_HOURS, SHIP_DEADLINE_HOURS } = require("./orderConfig");
const { pushToSeller, pushToBuyer } = require("./push");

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

const loadSeller = async (conversation) => {
    const sellerId = conversation.sellerId && conversation.sellerId._id ? conversation.sellerId._id : conversation.sellerId;
    return Seller.findById(sellerId).select("email businessName slug");
};


// Every moment below sends an email and a phone notification (push). Push is free. There is no SMS.

// where a buyer lands when they tap a notification
const buyerLink = (slug, conversation) => `/${slug}/chat/${conversation._id}`;

// notification text shows on a locked screen, so it never holds names, amounts or addresses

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

        pushToSeller(seller._id, {
            title: "New paid order",
            body: `Ship within ${SHIP_DEADLINE_HOURS} hours, or the buyer is refunded.`,
            url: "/dashboard/inbox",
            tag: `paid-${conversation._id}`,
        });

        pushToBuyer(conversation._id, {
            title: "Payment received",
            body: `Your payment is held safely. The seller has ${SHIP_DEADLINE_HOURS} hours to ship.`,
            url: buyerLink(seller.slug, conversation),
            tag: `paid-${conversation._id}`,
        });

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

// the buyer confirmed delivery: both sides are told by email, and the dispute window starts
const notifyDeliveryConfirmed = async (conversation) => {
    try {
        const seller = await loadSeller(conversation);
        if (!seller) return;

        pushToBuyer(conversation._id, {
            title: "Delivery confirmed",
            body: `You have ${DISPUTE_WINDOW_HOURS} hours to raise a problem. After that the seller is paid.`,
            url: buyerLink(seller.slug, conversation),
            tag: `delivered-${conversation._id}`,
        });

        pushToSeller(seller._id, {
            title: "Buyer confirmed delivery",
            body: `Your money is released in ${DISPUTE_WINDOW_HOURS} hours unless a dispute is raised.`,
            url: "/dashboard/inbox",
            tag: `delivered-${conversation._id}`,
        });

        await sendEmail(
            conversation.buyerEmail,
            `Delivery confirmed: order from ${seller.businessName}`,
            `<h2 style="color:#6d28d9;">Delivery confirmed ✅</h2>
             <p>You have <strong>${DISPUTE_WINDOW_HOURS} hours</strong> to raise a dispute if something is wrong. After that, the money is released to the seller.</p>
             ${buttonHtml(`${process.env.FRONTEND_URL}/my-orders`, "Open My Orders")}`
        );

        await sendEmail(
            seller.email,
            "The buyer confirmed delivery",
            `<h2 style="color:#6d28d9;">Delivery confirmed ✅</h2>
             <p>The buyer confirmed delivery. Your money is released in ${DISPUTE_WINDOW_HOURS} hours unless a dispute is raised.</p>
             ${buttonHtml(`${process.env.FRONTEND_URL}/dashboard/inbox`, "Open Order")}`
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

        pushToSeller(seller._id, {
            title: "Payment released",
            body: "Your money is on its way to your bank account.",
            url: "/dashboard",
            tag: `released-${conversation._id}`,
        });

        await sendEmail(
            seller.email,
            "Your payment has been released",
            `<h2 style="color:#6d28d9;">Your money has been released 💸</h2>
             <p>The payment for an order has been released and is on its way to your bank account.</p>
             ${buttonHtml(`${process.env.FRONTEND_URL}/dashboard/inbox`, "Open Dashboard")}`
        );

        const hadDispute = !!(conversation.dispute && conversation.dispute.raisedAt);
        if (hadDispute) return;

        pushToBuyer(conversation._id, {
            title: "Order complete",
            body: "Thank you for shopping on MoonStore. Tap to rate your order.",
            url: buyerLink(seller.slug, conversation),
            tag: `released-${conversation._id}`,
        });

        await sendEmail(
            conversation.buyerEmail,
            `Thank you for shopping with ${seller.businessName}`,
            `<h2 style="color:#6d28d9;">Thank you for shopping with ${escapeHtml(seller.businessName)} 💜</h2>
             <p>Your order is complete. Your payment was held safely by our banking partner until you confirmed your delivery, and only then was it released to the seller. That is how MoonStore protects every order.</p>
             <p>Loved it? Rate the store and what you bought. It takes one minute and helps other buyers.</p>
             ${buttonHtml(`${process.env.FRONTEND_URL}/my-orders`, "Rate My Order")}`
        );
    } catch (err) {
        console.error("notifyMoneyReleased failed:", err.message);
    }
};


// the seller marked the order as shipped (the SMS with the rider's number is sent separately)
const notifyOrderShipped = async (conversation) => {
    try {
        const seller = await loadSeller(conversation);
        if (!seller) return;

        pushToBuyer(conversation._id, {
            title: "Your order is on its way",
            body: "Open your order to see the parcel code. Confirm delivery only when you hold the parcel.",
            url: buyerLink(seller.slug, conversation),
            tag: `shipped-${conversation._id}`,
        });
    } catch (err) {
        console.error("notifyOrderShipped failed:", err.message);
    }
};

// the seller cancelled before shipping: the buyer is being refunded
const notifyOrderCancelled = async (conversation) => {
    try {
        const seller = await loadSeller(conversation);
        if (!seller) return;

        pushToBuyer(conversation._id, {
            title: "Order cancelled",
            body: "Your payment is being refunded. The payment fee cannot be returned.",
            url: buyerLink(seller.slug, conversation),
            tag: `cancelled-${conversation._id}`,
        });
    } catch (err) {
        console.error("notifyOrderCancelled failed:", err.message);
    }
};

// a dispute was raised: the other side is told. raisedBy is "buyer" or "seller"
const notifyDisputeRaised = async (conversation, raisedBy) => {
    try {
        const seller = await loadSeller(conversation);
        if (!seller) return;

        if (raisedBy === "buyer") {
            pushToSeller(seller._id, {
                title: "A dispute was raised",
                body: "A buyer raised a problem with an order. Open it to see what happens next.",
                url: `/dashboard/chat/${conversation._id}`,
                tag: `dispute-${conversation._id}`,
            });
        } else {
            pushToBuyer(conversation._id, {
                title: "A dispute was raised",
                body: "The seller raised a problem with your order. Open your order to see what happens next.",
                url: buyerLink(seller.slug, conversation),
                tag: `dispute-${conversation._id}`,
            });
        }
    } catch (err) {
        console.error("notifyDisputeRaised failed:", err.message);
    }
};

// MoonStore support needs both sides to answer in the chat
const notifyDisputeReview = async (conversation) => {
    try {
        const seller = await loadSeller(conversation);
        if (!seller) return;

        pushToBuyer(conversation._id, {
            title: "Support needs your reply",
            body: "MoonStore support is reviewing your order. Please reply in the order chat within 24 hours.",
            url: buyerLink(seller.slug, conversation),
            tag: `review-${conversation._id}`,
        });

        pushToSeller(seller._id, {
            title: "Support needs your reply",
            body: "MoonStore support is reviewing an order. Please reply in the order chat within 24 hours.",
            url: `/dashboard/chat/${conversation._id}`,
            tag: `review-${conversation._id}`,
        });
    } catch (err) {
        console.error("notifyDisputeReview failed:", err.message);
    }
};

// the buyer's last chance to raise a problem before the seller is paid
const notifyReleaseReminder = async (conversation, isDelivered) => {
    try {
        const seller = await loadSeller(conversation);
        if (!seller) return;

        pushToBuyer(conversation._id, {
            title: "Last chance to raise a problem",
            body: isDelivered
                ? "Your window to raise a problem closes in about 6 hours. After that the seller is paid."
                : "The seller will be paid in about 24 hours. Not received your order? Raise a dispute now.",
            url: buyerLink(seller.slug, conversation),
            tag: `reminder-${conversation._id}`,
        });
    } catch (err) {
        console.error("notifyReleaseReminder failed:", err.message);
    }
};

// the refund reached the buyer's side
const notifyOrderRefunded = async (conversation) => {
    try {
        const seller = await loadSeller(conversation);
        if (!seller) return;

        pushToBuyer(conversation._id, {
            title: "Refund sent",
            body: "Your refund has been sent. It can take a little time to show in your bank account.",
            url: buyerLink(seller.slug, conversation),
            tag: `refunded-${conversation._id}`,
        });

        pushToSeller(seller._id, {
            title: "An order was refunded",
            body: "An order was refunded to the buyer. Open your orders to see it.",
            url: "/dashboard/inbox",
            tag: `refunded-${conversation._id}`,
        });
    } catch (err) {
        console.error("notifyOrderRefunded failed:", err.message);
    }
};

module.exports = {
    notifyOrderPaid,
    notifyDeliveryConfirmed,
    notifyMoneyReleased,
    notifyOrderShipped,
    notifyOrderCancelled,
    notifyDisputeRaised,
    notifyDisputeReview,
    notifyReleaseReminder,
    notifyOrderRefunded,
};