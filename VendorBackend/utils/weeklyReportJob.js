const Seller = require("../models/Seller");
const { buildWeeklyReport, getWeekRange, lagosDateKey } = require("../controllers/AnalyticsController");
const { sendWeeklyReportEmail } = require("./mailer");

const PAUSE_MS = 700; // Resend allows about 2 emails a second
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Emails last week's report to every seller who turned it on. Safe to run many times:
// each seller is marked for that week first, so nobody gets the same week twice.
const sendWeeklyReports = async () => {
  const weekKey = lagosDateKey(getWeekRange(1).start);

  const sellers = await Seller.find({
    weeklyReportEmail: true,
    isActive: true,
    weeklyReportLastSent: { $ne: weekKey },
  })
    .select("_id email businessName")
    .limit(200);

  for (const seller of sellers) {
    const claim = await Seller.updateOne(
      { _id: seller._id, weeklyReportLastSent: { $ne: weekKey } },
      { $set: { weeklyReportLastSent: weekKey } }
    );

    const modified = claim.modifiedCount !== undefined ? claim.modifiedCount : claim.nModified;
    if (modified !== 1) continue;

    try {
      const report = await buildWeeklyReport(seller._id, 1);
      const hasActivity = report.visitors > 0 || report.orders > 0 || report.paidToBank > 0 || report.heldInEscrow > 0;

      // a seller with nothing to report gets no email
      if (!hasActivity) continue;

      await sendWeeklyReportEmail(seller.email, seller.businessName, report);
      await sleep(PAUSE_MS);
    } catch (err) {
      console.error("Weekly report failed for seller", seller._id.toString(), err.message);
    }
  }
};

module.exports = { sendWeeklyReports };