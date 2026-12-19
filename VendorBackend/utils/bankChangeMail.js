const { resend, escapeHtml } = require("./mailer");

// asks the seller to confirm a payout account change. Returns true when the email was sent
const sendBankChangeConfirmEmail = async (email, businessName, bankName, lastFour, link) => {
    try {
        await resend.emails.send({
            from: "MoonStore <noreply@moonstore.ng>",
            to: email,
            subject: "Confirm your MoonStore payout account change",
            html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
          <h2 style="color: #6c47ff;">Confirm your payout account change</h2>
          <p>Hi ${escapeHtml(businessName)}, you asked to change the bank account for your sales payouts to ${escapeHtml(bankName || "a new bank")} ending in <strong>${escapeHtml(lastFour)}</strong>.</p>
          <p>Nothing changes until you confirm. The link works once and expires in 1 hour.</p>
          <p>For your safety, we only keep the last 4 digits of your account number.</p>
          <p><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;background:#6c47ff;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:600;">Review and confirm</a></p>
          <p style="color:#b91c1c;"><strong>If this was not you</strong>, do not tap the button. Change your password now and contact MoonStore support on WhatsApp: 09126664419.</p>
          <p style="color:#9ca3af;font-size:12px;margin-top:24px;">MoonStore: Buy with Greater Confidence. Sell with Less Stress.</p>
        </div>
      `,
        });
        return true;
    } catch (err) {
        console.error("Bank change confirm email error:", err.message);
        return false;
    }
};

module.exports = { sendBankChangeConfirmEmail };