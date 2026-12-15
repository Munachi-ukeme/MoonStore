const Transaction = require("../models/Transaction");
const Conversation = require("../models/Conversation");
const Seller = require("../models/Seller");
const Product = require("../models/Product");
const OrderReview = require("../models/OrderReview");
const ExitSurvey = require("../models/ExitSurvey");
const SellerEvent = require("../models/SellerEvent");
const { EXIT_REASONS } = require("../utils/exitReasons");
const { verifyAdmin } = require("./adminController");

const TIME_ZONE = "Africa/Lagos";
const LAGOS_OFFSET_MS = 60 * 60 * 1000; // Lagos is UTC+1 all year
const DAY_MS = 24 * 60 * 60 * 1000;

// the platform fee is 4% of a sale, but never less than the minimum or more than the maximum
const FEE_MIN = 500;
const FEE_MAX = 5000;

const AT_RISK_FROM_DAYS = 14; // no sale for this long = worth a personal call
const AT_RISK_LIST_SIZE = 20;

// ── month helpers, always in Lagos time. A month is written like "2026-12" ──
const monthKeyOf = (date) => new Date(new Date(date).getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 7);

const addMonths = (key, count) => {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + count, 1)).toISOString().slice(0, 7);
};

const monthStart = (key) => {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1) - LAGOS_OFFSET_MS);
};

const lastMonths = (count) => {
  const current = monthKeyOf(new Date());
  return Array.from({ length: count }, (_, i) => addMonths(current, i - (count - 1)));
};

const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

const median = (numbers) => {
  if (numbers.length === 0) return 0;
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round(((sorted[middle - 1] + sorted[middle]) / 2) * 10) / 10;
};

const countOf = (rows) => (rows && rows[0] ? rows[0].count : 0);

// ── GET /api/admin/insights ──
// every number on the admin Insights page, in one answer
const getInsights = async (req, res) => {
  try {
    if (!verifyAdmin(req, res)) return;

    const now = new Date();
    const d30 = new Date(now.getTime() - 30 * DAY_MS);
    const d60 = new Date(now.getTime() - 60 * DAY_MS);
    const d90 = new Date(now.getTime() - 90 * DAY_MS);

    const months = lastMonths(12);
    const currentMonth = months[months.length - 1];
    const start12 = monthStart(months[0]);
    const monthFormat = { format: "%Y-%m", timezone: TIME_ZONE };

    const [
      monthlyRows,
      activeRows,
      sellerStatRows,
      saleMonthRows,
      sellers,
      deletedEvents,
      productSellerIds,
      chatRows,
      buyerRows,
      reviewRows,
      completedOrders,
      exitRows,
      latestSurveys,
      eventRows,
    ] = await Promise.all([
      // money by month (items 2, 4, 5, 6)
      Transaction.aggregate([
        { $match: { type: "order", paidAt: { $gte: start12 } } },
        {
          $group: {
            _id: { $dateToString: { ...monthFormat, date: "$paidAt" } },
            gmv: { $sum: "$amount" },
            revenue: { $sum: "$platformFee" },
            orders: { $sum: 1 },
            atMinimum: { $sum: { $cond: [{ $eq: ["$platformFee", FEE_MIN] }, 1, 0] } },
            atMaximum: { $sum: { $cond: [{ $eq: ["$platformFee", FEE_MAX] }, 1, 0] } },
          },
        },
      ]),

      // sellers who made a sale in the last 30 days, and in the 30 days before (item 1)
      Transaction.aggregate([
        { $match: { type: "order", paidAt: { $gte: d60 } } },
        {
          $facet: {
            current: [{ $match: { paidAt: { $gte: d30 } } }, { $group: { _id: "$sellerId" } }, { $count: "count" }],
            previous: [{ $match: { paidAt: { $lt: d30 } } }, { $group: { _id: "$sellerId" } }, { $count: "count" }],
          },
        },
      ]),

      // one row per seller: first sale, last sale, sales in the last 12 months (items 7, 8, 9, 10)
      Transaction.aggregate([
        { $match: { type: "order" } },
        {
          $group: {
            _id: "$sellerId",
            firstSaleAt: { $min: "$paidAt" },
            lastSaleAt: { $max: "$paidAt" },
            gmv12: { $sum: { $cond: [{ $gte: ["$paidAt", start12] }, "$amount", 0] } },
            orders12: { $sum: { $cond: [{ $gte: ["$paidAt", start12] }, 1, 0] } },
          },
        },
      ]),

      // which months each seller sold in (item 3)
      Transaction.aggregate([
        { $match: { type: "order" } },
        { $group: { _id: { sellerId: "$sellerId", month: { $dateToString: { ...monthFormat, date: "$paidAt" } } } } },
      ]),

      Seller.find()
        .select("businessName whatsappNumber createdAt isActive subaccountVerified")
        .lean(),

      SellerEvent.find({ type: "deleted" }).select("sellerId signedUpAt").lean(),

      Product.distinct("sellerId"),

      // chats started and chats paid, last 90 days (item 11)
      Conversation.aggregate([
        { $match: { createdAt: { $gte: d90 } } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),

      // repeat buyers (item 12)
      Transaction.aggregate([
        { $match: { type: "order", buyerEmail: { $ne: null } } },
        { $group: { _id: { $toLower: "$buyerEmail" }, orders: { $sum: 1 } } },
        {
          $group: {
            _id: null,
            buyers: { $sum: 1 },
            repeat: { $sum: { $cond: [{ $gte: ["$orders", 2] }, 1, 0] } },
          },
        },
      ]),

      // reviews (item 13). Removed reviews do not count towards the average
      OrderReview.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            average: { $avg: { $cond: [{ $eq: ["$isRemoved", false] }, "$storeRating", "$$REMOVE"] } },
          },
        },
      ]),
      Conversation.countDocuments({ escrowStatus: "released" }),

      // why sellers leave (item 15)
      ExitSurvey.aggregate([{ $group: { _id: "$reasonCategory", count: { $sum: 1 } } }]),
      ExitSurvey.find().sort({ createdAt: -1 }).limit(8).select("businessName reasonCategory reason createdAt").lean(),

      // sellers deactivated, reactivated and deleted by month (item 16)
      SellerEvent.aggregate([
        { $match: { createdAt: { $gte: start12 } } },
        {
          $group: {
            _id: { month: { $dateToString: { ...monthFormat, date: "$createdAt" } }, type: "$type" },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    // ── money by month ──
    const monthlyById = {};
    monthlyRows.forEach((row) => {
      monthlyById[row._id] = row;
    });

    const monthly = months.map((month) => {
      const row = monthlyById[month] || { gmv: 0, revenue: 0, orders: 0 };
      return {
        month,
        gmv: row.gmv,
        revenue: row.revenue,
        orders: row.orders,
        averageOrder: row.orders > 0 ? Math.round(row.gmv / row.orders) : 0,
      };
    });

    const totalOrders = monthlyRows.reduce((sum, row) => sum + row.orders, 0);
    const totalGmv = monthlyRows.reduce((sum, row) => sum + row.gmv, 0);
    const totalAtMinimum = monthlyRows.reduce((sum, row) => sum + row.atMinimum, 0);
    const totalAtMaximum = monthlyRows.reduce((sum, row) => sum + row.atMaximum, 0);

    const fees = {
      minimum: FEE_MIN,
      maximum: FEE_MAX,
      orders: totalOrders,
      averageOrder: totalOrders > 0 ? Math.round(totalGmv / totalOrders) : 0,
      atMinimum: totalAtMinimum,
      atMaximum: totalAtMaximum,
      atMinimumPercent: percent(totalAtMinimum, totalOrders),
      atMaximumPercent: percent(totalAtMaximum, totalOrders),
    };

    // ── sellers ──
    const statsById = new Map(sellerStatRows.map((row) => [String(row._id), row]));
    const sellerById = new Map(sellers.map((seller) => [String(seller._id), seller]));
    const productSellers = new Set(productSellerIds.map(String));

    // everyone who ever signed up: sellers still here, plus sellers who were deleted
    const signups = sellers.map((seller) => ({ id: String(seller._id), signedUpAt: seller.createdAt }));
    deletedEvents.forEach((event) => {
      if (!sellerById.has(String(event.sellerId))) {
        signups.push({ id: String(event.sellerId), signedUpAt: event.signedUpAt });
      }
    });

    // ── 3-month retention by signup month (item 3) ──
    const salesMonths = new Map();
    saleMonthRows.forEach((row) => {
      const id = String(row._id.sellerId);
      if (!salesMonths.has(id)) salesMonths.set(id, new Set());
      salesMonths.get(id).add(row._id.month);
    });

    const cohortOf = {};
    signups.forEach((signup) => {
      const month = monthKeyOf(signup.signedUpAt);
      if (!cohortOf[month]) cohortOf[month] = [];
      cohortOf[month].push(signup.id);
    });

    const retention = months.map((month) => {
      const members = cohortOf[month] || [];

      const after = (count) => {
        const target = addMonths(month, count);
        if (target >= currentMonth || members.length === 0) return null; // that month is not finished yet
        const retained = members.filter((id) => salesMonths.has(id) && salesMonths.get(id).has(target)).length;
        return { retained, percent: percent(retained, members.length) };
      };

      return { month, signups: members.length, after1: after(1), after2: after(2), after3: after(3) };
    });

    // ── signups vs first sale, last 90 days (item 7) ──
    const recent = signups.filter((signup) => new Date(signup.signedUpAt) >= d90);
    const daysToFirst = [];
    let stillWaiting = 0;

    recent.forEach((signup) => {
      const stat = statsById.get(signup.id);

      if (stat) {
        const days = (new Date(stat.firstSaleAt) - new Date(signup.signedUpAt)) / DAY_MS;
        daysToFirst.push(Math.max(0, Math.round(days * 10) / 10));
      } else if (now - new Date(signup.signedUpAt) > 14 * DAY_MS) {
        stillWaiting += 1;
      }
    });

    const firstSale = {
      signups: recent.length,
      madeSale: daysToFirst.length,
      madeSalePercent: percent(daysToFirst.length, recent.length),
      medianDays: median(daysToFirst),
      withinWeek: daysToFirst.filter((days) => days <= 7).length,
      stillWaitingOver14Days: stillWaiting,
    };

    // ── where sellers get stuck (item 8) ──
    const verified = sellers.filter((seller) => seller.subaccountVerified);
    const withProducts = verified.filter((seller) => productSellers.has(String(seller._id)));
    const withSale = withProducts.filter((seller) => statsById.has(String(seller._id)));

    const funnel = [
      { step: "Signed up", count: sellers.length },
      { step: "Payout verified", count: verified.length },
      { step: "Added products", count: withProducts.length },
      { step: "Made a first sale", count: withSale.length },
    ];

    // ── top 10 sellers, last 12 months (item 9) ──
    const ranked = sellerStatRows.filter((row) => row.gmv12 > 0).sort((a, b) => b.gmv12 - a.gmv12);
    const gmv12Total = ranked.reduce((sum, row) => sum + row.gmv12, 0);

    const topSellers = ranked.slice(0, 10).map((row) => {
      const seller = sellerById.get(String(row._id));
      return {
        businessName: seller ? seller.businessName : "Deleted seller",
        gmv: row.gmv12,
        orders: row.orders12,
        share: percent(row.gmv12, gmv12Total),
      };
    });

    const top3Share = percent(
      ranked.slice(0, 3).reduce((sum, row) => sum + row.gmv12, 0),
      gmv12Total
    );

    // ── at-risk sellers (item 10) ──
    const atRiskAll = sellers
      .filter((seller) => seller.isActive && statsById.has(String(seller._id)))
      .map((seller) => {
        const stat = statsById.get(String(seller._id));
        return {
          businessName: seller.businessName,
          whatsappNumber: seller.whatsappNumber,
          daysSinceSale: Math.floor((now - new Date(stat.lastSaleAt)) / DAY_MS),
          gmv: stat.gmv12,
        };
      })
      .filter((seller) => seller.daysSinceSale >= AT_RISK_FROM_DAYS)
      .sort((a, b) => b.gmv - a.gmv);

    const atRisk = { fromDays: AT_RISK_FROM_DAYS, count: atRiskAll.length, sellers: atRiskAll.slice(0, AT_RISK_LIST_SIZE) };

    // ── buyers ──
    const chatStarted = chatRows.reduce((sum, row) => sum + row.count, 0);
    const chatPaid = (chatRows.find((row) => row._id === "paid") || { count: 0 }).count;

    const buyers = buyerRows[0] || { buyers: 0, repeat: 0 };
    const reviews = reviewRows[0] || { total: 0, average: 0 };

    // ── growth and losses ──
    const exitCounts = {};
    let exitUnsorted = 0;
    exitRows.forEach((row) => {
      if (row._id && EXIT_REASONS[row._id]) exitCounts[row._id] = row.count;
      else exitUnsorted += row.count;
    });

    const exitReasons = Object.keys(EXIT_REASONS)
      .map((key) => ({ key, label: EXIT_REASONS[key], count: exitCounts[key] || 0 }))
      .sort((a, b) => b.count - a.count);

    const eventsByMonth = {};
    eventRows.forEach((row) => {
      if (!eventsByMonth[row._id.month]) eventsByMonth[row._id.month] = {};
      eventsByMonth[row._id.month][row._id.type] = row.count;
    });

    const churn = months.map((month) => {
      const events = eventsByMonth[month] || {};
      return {
        month,
        deactivated: events.deactivated || 0,
        reactivated: events.reactivated || 0,
        deleted: events.deleted || 0,
      };
    });

    res.json({
      generatedAt: now,
      activeSellers: { last30: countOf(activeRows[0] && activeRows[0].current), previous30: countOf(activeRows[0] && activeRows[0].previous) },
      monthly,
      fees,
      retention,
      firstSale,
      funnel,
      topSellers: { sellers: topSellers, top3Share, totalGmv: gmv12Total },
      atRisk,
      chat: { started: chatStarted, paid: chatPaid, percent: percent(chatPaid, chatStarted) },
      repeatBuyers: { buyers: buyers.buyers, repeat: buyers.repeat, percent: percent(buyers.repeat, buyers.buyers) },
      reviews: {
        total: reviews.total,
        average: reviews.average ? Math.round(reviews.average * 10) / 10 : 0,
        completedOrders,
        percent: percent(reviews.total, completedOrders),
      },
      exit: { reasons: exitReasons, older: exitUnsorted, latest: latestSurveys },
      churn,
    });
  } catch (err) {
    console.error("getInsights error:", err.message);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
};

module.exports = { getInsights };