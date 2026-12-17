const Analytics = require("../models/Analytics");
const Conversation = require("../models/Conversation");
const Seller = require("../models/Seller");
const mongoose = require("mongoose");

const TIME_ZONE = "Africa/Lagos";
const LAGOS_OFFSET_MS = 60 * 60 * 1000; // Lagos is UTC+1 all year

const trackStoreVisit = async (req, res) => {
  try {
    const { sellerId, sessionId, referrer } = req.body;

    if (!sellerId || !mongoose.isValidObjectId(sellerId)) {
      return res.status(400).json({ error: "sellerId is required" });
    }

    await Analytics.create({
      sellerId,
      type: "store_visit",
      sessionId: typeof sessionId === "string" ? sessionId.slice(0, 100) : "",
      referrer: typeof referrer === "string" ? referrer.slice(0, 300) : "",
    });

    res.status(201).json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to track store visit" });
  }
};

const trackProductClick = async (req, res) => {
  try {
    const { sellerId, productId, sessionId } = req.body;

    if (!mongoose.isValidObjectId(sellerId) || !mongoose.isValidObjectId(productId)) {
      return res.status(400).json({ error: "sellerId and productId are required" });
    }

    await Analytics.create({
      sellerId,
      type: "product_click",
      productId,
      sessionId: typeof sessionId === "string" ? sessionId.slice(0, 100) : "",
    });

    res.status(201).json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to track product click" });
  }
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const PERIODS = ["today", "7d", "this_week", "last_week", "30d", "month", "last_month", "this_year", "last_year", "custom"];
const MAX_CUSTOM_DAYS = 366;

// today's year / month / day as they are in Lagos right now
const lagosToday = () => {
  const now = new Date(Date.now() + LAGOS_OFFSET_MS);
  return { year: now.getUTCFullYear(), month: now.getUTCMonth(), day: now.getUTCDate() };
};

// the instant a Lagos day begins. Extra days or months roll over by themselves
const lagosMidnight = (year, month, day) => new Date(Date.UTC(year, month, day) - LAGOS_OFFSET_MS);

// the instant the Lagos day began, "daysAgo" days back (0 = today, -1 = tomorrow)
const startOfLagosDay = (daysAgo) => {
  const { year, month, day } = lagosToday();
  return lagosMidnight(year, month, day - daysAgo);
};

const lagosDateKey = (instant) => new Date(instant.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 10);

// "2026-12-14" -> the instant that Lagos day begins, or null when it is not a real date
const parseLagosDay = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const [year, month, day] = value.split("-").map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));

  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;

  return lagosMidnight(year, month - 1, day);
};

// a week runs from Monday 00:00 to Sunday 23:59 (Lagos time)
const WEEK_MS = 7 * DAY_MS;

// weeksBack 0 = this week so far, 1 = last week
const getWeekRange = (weeksBack) => {
  const { year, month, day } = lagosToday();
  const weekday = new Date(Date.UTC(year, month, day)).getUTCDay(); // 0 = Sunday
  const sinceMonday = (weekday + 6) % 7;
  const start = lagosMidnight(year, month, day - sinceMonday - weeksBack * 7);

  return { start, end: new Date(start.getTime() + WEEK_MS) };
};

// start (included) and end (not included) of each period, in Lagos time
const getRange = (period, from, to) => {
  const { year, month } = lagosToday();
  const tomorrow = startOfLagosDay(-1);

  if (period === "custom") {
    const start = parseLagosDay(from);
    const lastDay = parseLagosDay(to);

    if (!start || !lastDay || start > lastDay) return { error: "Choose a valid start date and end date." };
    if (start >= tomorrow) return { error: "Dates cannot be in the future." };

    const end = new Date(Math.min(lastDay.getTime() + DAY_MS, tomorrow.getTime()));

    if ((end.getTime() - start.getTime()) / DAY_MS > MAX_CUSTOM_DAYS) {
      return { error: "Choose a range of up to 1 year." };
    }

    return { start, end };
  }

  if (period === "today") return { start: startOfLagosDay(0), end: tomorrow };
  if (period === "this_week") return { start: getWeekRange(0).start, end: tomorrow };
  if (period === "last_week") return getWeekRange(1);
  if (period === "30d") return { start: startOfLagosDay(29), end: tomorrow };
  if (period === "month") return { start: lagosMidnight(year, month, 1), end: tomorrow };
  if (period === "last_month") return { start: lagosMidnight(year, month - 1, 1), end: lagosMidnight(year, month, 1) };
  if (period === "this_year") return { start: lagosMidnight(year, 0, 1), end: tomorrow };
  if (period === "last_year") return { start: lagosMidnight(year - 1, 0, 1), end: lagosMidnight(year, 0, 1) };
  return { start: startOfLagosDay(6), end: tomorrow };
};

const pad = (number) => String(number).padStart(2, "0");

// money that really reached the seller's bank: payouts EscrowPay reported as completed.
// Older payouts have no completed date, so the date the payout was requested is used
// pass bucketFormat to get one row per day or hour, or leave it out for one total
const paidToBankPipeline = (sellerObjectId, inRange, bucketFormat) => [
  { $match: { sellerId: sellerObjectId, payoutStatus: "completed" } },
  { $addFields: { paidOn: { $ifNull: ["$payoutCompletedAt", "$payoutRequestedAt"] } } },
  { $match: { paidOn: inRange } },
  {
    $group: {
      _id: bucketFormat ? { $dateToString: { ...bucketFormat, date: "$paidOn" } } : null,
      totalMinor: { $sum: "$payoutAmountMinor" },
      count: { $sum: 1 },
    },
  },
];

// money still held in escrow right now, after MoonStore's commission. Cancelled orders are left out
// because the buyer gets that money back
const heldInEscrowPipeline = (sellerObjectId) => [
  { $match: { sellerId: sellerObjectId, escrowStatus: "held", cancelledAt: null } },
  {
    $addFields: {
      grossMinor: {
        $multiply: [{ $add: ["$amount", { $ifNull: ["$shippingDetails.deliveryFee", 0] }] }, 100],
      },
    },
  },
  {
    $addFields: {
      commissionMinor: {
        $ceil: {
          $divide: [{ $multiply: ["$grossMinor", { $ifNull: ["$marketplaceCommissionBps", 0] }] }, 10000],
        },
      },
    },
  },
  {
    $group: {
      _id: null,
      totalMinor: { $sum: { $subtract: ["$grossMinor", "$commissionMinor"] } },
      count: { $sum: 1 },
    },
  },
];

const toNaira = (minor) => Math.round(minor / 100);

// ── GET /api/analytics/overview?period=today|7d|30d|month|last_month ──
// one call feeds the whole dashboard: bank money, escrow, chart, orders to ship and best sellers
const getDashboardOverview = async (req, res) => {
  try {
    const period = PERIODS.includes(req.query.period) ? req.query.period : "7d";
        const range = getRange(period, req.query.from, req.query.to);

    if (range.error) {
      return res.status(400).json({ error: range.error });
    }

    const { start, end } = range;
    // one single day (today, or a custom day) is shown hour by hour
    const hourly = end.getTime() - start.getTime() === DAY_MS;

    const sellerObjectId = new mongoose.Types.ObjectId(req.seller._id);
    const bucketFormat = { format: hourly ? "%Y-%m-%dT%H" : "%Y-%m-%d", timezone: TIME_ZONE };
    const inRange = { $gte: start, $lt: end };

    const [visitData, orderRows, toShip, bestSellers, paidRows, heldRows, disputedCount, sellerRow] = await Promise.all([
      // unique visitors: one person opening the store ten times in the same hour or day counts once
      Analytics.aggregate([
        { $match: { sellerId: sellerObjectId, type: "store_visit", createdAt: inRange } },
        {
          $addFields: {
            bucket: { $dateToString: { ...bucketFormat, date: "$createdAt" } },
            visitor: { $cond: [{ $eq: ["$sessionId", ""] }, { $toString: "$_id" }, "$sessionId"] },
          },
        },
        {
          $facet: {
            buckets: [
              { $group: { _id: { bucket: "$bucket", visitor: "$visitor" } } },
              { $group: { _id: "$_id.bucket", visitors: { $sum: 1 } } },
            ],
            total: [{ $group: { _id: "$visitor" } }, { $count: "count" }],
          },
        },
      ]),

      Conversation.aggregate([
        { $match: { sellerId: sellerObjectId, status: "paid", paidAt: inRange } },
        {
          $group: {
            _id: { $dateToString: { ...bucketFormat, date: "$paidAt" } },
            orders: { $sum: 1 },
          },
        },
      ]),

      // paid, not shipped yet, not cancelled. This is a live number, so it ignores the period
      Conversation.countDocuments({
        sellerId: sellerObjectId,
        status: "paid",
        orderStage: "payment_held",
        shippedAt: null,
        cancelledAt: null,
      }),

      Conversation.aggregate([
        { $match: { sellerId: sellerObjectId, status: "paid", paidAt: inRange } },
        { $unwind: "$orderedProductSnapshot" },
        {
          $group: {
            _id: "$orderedProductSnapshot.productId",
            name: { $first: "$orderedProductSnapshot.name" },
            image: { $first: "$orderedProductSnapshot.image" },
            units: { $sum: "$orderedProductSnapshot.quantity" },
            revenue: {
              $sum: { $multiply: ["$orderedProductSnapshot.price", "$orderedProductSnapshot.quantity"] },
            },
          },
        },
        { $sort: { units: -1, revenue: -1 } },
        { $limit: 5 },
      ]),

      // received in the seller's bank during this period
      Conversation.aggregate(paidToBankPipeline(sellerObjectId, inRange, bucketFormat)),

      // live numbers: money held in escrow, and orders in dispute
      Conversation.aggregate(heldInEscrowPipeline(sellerObjectId)),
      Conversation.countDocuments({ sellerId: sellerObjectId, escrowStatus: "disputed" }),

      Seller.findById(sellerObjectId).select("weeklyReportEmail"),
    ]);

    const visitsByBucket = {};
    ((visitData[0] && visitData[0].buckets) || []).forEach((row) => {
      visitsByBucket[row._id] = row.visitors;
    });

    const ordersByBucket = {};
    orderRows.forEach((row) => {
      ordersByBucket[row._id] = row;
    });

    // every hour or day appears, even with no activity, so the chart has no gaps
    const keys = [];
    if (hourly) {
      const dayKey = lagosDateKey(start);
      for (let hour = 0; hour < 24; hour++) {
        if (start.getTime() + hour * HOUR_MS > Date.now()) break;
        keys.push(`${dayKey}T${pad(hour)}`);
      }
    } else {
      for (let time = start.getTime(); time < end.getTime(); time += DAY_MS) {
        keys.push(lagosDateKey(new Date(time)));
      }
    }

    const receivedByBucket = {};
    paidRows.forEach((row) => {
      receivedByBucket[row._id] = row;
    });

    const series = keys.map((key) => ({
      date: key,
      visitors: visitsByBucket[key] || 0,
      orders: ordersByBucket[key] ? ordersByBucket[key].orders : 0,
      received: receivedByBucket[key] ? toNaira(receivedByBucket[key].totalMinor) : 0,
    }));

    const visitors = (visitData[0] && visitData[0].total[0] && visitData[0].total[0].count) || 0;
    const orders = series.reduce((sum, point) => sum + point.orders, 0);
    const received = series.reduce((sum, point) => sum + point.received, 0);
    const payouts = paidRows.reduce((sum, row) => sum + row.count, 0);
    const conversion = visitors > 0 ? Math.min(100, Math.round((orders / visitors) * 1000) / 10) : 0;


    res.json({
      period,
      from: lagosDateKey(start),
      to: lagosDateKey(new Date(end.getTime() - 1)),
      hourly,
      series,
      totals: { visitors, orders, conversion },
      money: {
        paidToBank: received,
        paidCount: payouts,
        heldInEscrow: heldRows[0] ? toNaira(heldRows[0].totalMinor) : 0,
        heldCount: heldRows[0] ? heldRows[0].count : 0,
        disputedCount,
      },
      weeklyEmailOn: !!(sellerRow && sellerRow.weeklyReportEmail),
      toShip,
      bestSellers: bestSellers.map((item) => ({
        productId: item._id,
        name: item.name,
        image: item.image || "",
        units: item.units,
        revenue: item.revenue,
      })),
    });
  } catch (err) {
    console.error("getDashboardOverview error:", err.message);
    res.status(500).json({ error: "Failed to load the dashboard" });
  }
};

// ─────────────────────────── weekly report (Monday email) ───────────────────────────
// one short, honest sentence for the seller
const pickWeeklyMessage = ({ visitors, orders, paidToBank, toShip }) => {
  if (paidToBank > 0) {
    return "Money from your sales reached your bank. Keep sharing your store link to bring in more orders.";
  }
  if (toShip > 0) {
    return `${toShip} paid order${toShip === 1 ? " is" : "s are"} waiting for you to ship. Shipping on time keeps buyers happy and gets you paid.`;
  }
  if (orders > 0) {
    return "You made sales. Once your buyers confirm delivery, the money goes to your bank.";
  }
  if (visitors > 0) {
    return "People are visiting your store but nobody has ordered yet. Clear photos and fair prices help buyers decide.";
  }
  return "No visitors yet. Share your store link on WhatsApp, Instagram and Facebook to get your first customers.";
};

const buildWeeklyReport = async (sellerId, weeksBack) => {
  const sellerObjectId = new mongoose.Types.ObjectId(sellerId);
  const { start, end } = getWeekRange(weeksBack);
  const inRange = { $gte: start, $lt: end };

  const [visitRows, orderRows, bestRows, paidRows, heldRows, toShip] = await Promise.all([
    Analytics.aggregate([
      { $match: { sellerId: sellerObjectId, type: "store_visit", createdAt: inRange } },
      { $addFields: { visitor: { $cond: [{ $eq: ["$sessionId", ""] }, { $toString: "$_id" }, "$sessionId"] } } },
      { $group: { _id: "$visitor" } },
      { $count: "count" },
    ]),

    Conversation.aggregate([
      { $match: { sellerId: sellerObjectId, status: "paid", paidAt: inRange } },
      { $group: { _id: null, orders: { $sum: 1 } } },
    ]),

    Conversation.aggregate([
      { $match: { sellerId: sellerObjectId, status: "paid", paidAt: inRange } },
      { $unwind: "$orderedProductSnapshot" },
      {
        $group: {
          _id: "$orderedProductSnapshot.productId",
          name: { $first: "$orderedProductSnapshot.name" },
          image: { $first: "$orderedProductSnapshot.image" },
          units: { $sum: "$orderedProductSnapshot.quantity" },
          revenue: { $sum: { $multiply: ["$orderedProductSnapshot.price", "$orderedProductSnapshot.quantity"] } },
        },
      },
      { $sort: { units: -1, revenue: -1 } },
      { $limit: 1 },
    ]),

    Conversation.aggregate(paidToBankPipeline(sellerObjectId, inRange)),
    Conversation.aggregate(heldInEscrowPipeline(sellerObjectId)),

    Conversation.countDocuments({
      sellerId: sellerObjectId,
      status: "paid",
      orderStage: "payment_held",
      shippedAt: null,
      cancelledAt: null,
    }),
  ]);

  const visitors = (visitRows[0] && visitRows[0].count) || 0;
  const orders = orderRows[0] ? orderRows[0].orders : 0;
  const conversion = visitors > 0 ? Math.min(100, Math.round((orders / visitors) * 1000) / 10) : 0;
  const paidToBank = paidRows[0] ? toNaira(paidRows[0].totalMinor) : 0;
  const heldInEscrow = heldRows[0] ? toNaira(heldRows[0].totalMinor) : 0;
  const best = bestRows[0] || null;

  return {
    weekStart: lagosDateKey(start),
    weekEnd: lagosDateKey(new Date(end.getTime() - 1)),
    visitors,
    orders,
    conversion,
    bestSeller: best ? { name: best.name, image: best.image || "", units: best.units, revenue: best.revenue } : null,
    paidToBank,
    paidCount: paidRows[0] ? paidRows[0].count : 0,
    heldInEscrow,
    heldCount: heldRows[0] ? heldRows[0].count : 0,
    toShip,
    message: pickWeeklyMessage({ visitors, orders, paidToBank, toShip }),
  };
};

// ── PUT /api/analytics/weekly-report/email  body: { on: true | false } ──
const setWeeklyReportEmail = async (req, res) => {
  try {
    if (typeof req.body.on !== "boolean") {
      return res.status(400).json({ error: "Choose on or off" });
    }

    await Seller.updateOne({ _id: req.seller._id }, { $set: { weeklyReportEmail: req.body.on } });

    res.json({ emailOn: req.body.on });
  } catch (err) {
    console.error("setWeeklyReportEmail error:", err.message);
    res.status(500).json({ error: "Could not save your choice" });
  }
};

module.exports = {
  trackStoreVisit,
  trackProductClick,
  getDashboardOverview,
  setWeeklyReportEmail,
  buildWeeklyReport,
  getWeekRange,
  lagosDateKey,
};