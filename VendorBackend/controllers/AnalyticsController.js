const Analytics = require("../models/Analytics");
const Conversation = require("../models/Conversation");
const Transaction = require("../models/Transaction");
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

const getAnalyticsSummary = async (req, res) => {
  try {
    const sellerId = req.seller._id;
    const { period } = req.query;

    const now = new Date();
    let startDate;
    let endDate = new Date();

    if (period === "today") {
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    } else if (period === "week") {
      const day = now.getDay();
      startDate = new Date(now);
      startDate.setDate(now.getDate() - day);
      startDate.setHours(0, 0, 0, 0);
    } else if (period === "month") {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (period === "last_month") {
      startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      endDate = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
    } else if (period === "year") {
      startDate = new Date(now.getFullYear(), 0, 1);
    } else if (period === "last_year") {
      startDate = new Date(now.getFullYear() - 1, 0, 1);
      endDate = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59);
    } else {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    const dateFilter = { $gte: startDate, $lte: endDate };
    const sellerObjectId = new mongoose.Types.ObjectId(sellerId);

    const storeVisits = await Analytics.countDocuments({
      sellerId,
      type: "store_visit",
      createdAt: dateFilter,
    });

    const orders = await Conversation.countDocuments({
      sellerId,
      createdAt: dateFilter,
    });

    const productsSold = await Conversation.countDocuments({
      sellerId,
      status: "paid",
      paidAt: dateFilter,
    });

    // Total Sales — gross value of everything paid for in this period,
    // regardless of what stage it's at now (held, shipped, released, disputed)
    const totalSalesAggregate = await Conversation.aggregate([
      {
        $match: {
          sellerId: sellerObjectId,
          status: "paid",
          paidAt: dateFilter,
        },
      },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]);
    const totalSales = totalSalesAggregate[0]?.total || 0;

    // Held in Escrow — money paid in this period that is STILL locked up,
    // not yet released to the seller and not refunded/disputed away
    const heldAggregate = await Conversation.aggregate([
      {
        $match: {
          sellerId: sellerObjectId,
          escrowStatus: "held",
          paidAt: dateFilter,
        },
      },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]);
    const heldInEscrow = heldAggregate[0]?.total || 0;

    // Released to You — real take-home, only orders actually released in
    // this period (filtered by releasedAt, not paidAt — this answers
    // "how much actually hit my account during this period")
    const releasedAggregate = await Transaction.aggregate([
      {
        $match: {
          sellerId: sellerObjectId,
          type: "order",
        },
      },
      {
        $lookup: {
          from: "conversations",
          localField: "conversationId",
          foreignField: "_id",
          as: "conversation",
        },
      },
      { $unwind: "$conversation" },
      {
        $match: {
          "conversation.escrowStatus": "released",
          "conversation.releasedAt": dateFilter,
        },
      },
      {
        $group: {
          _id: null,
          totalAmount: { $sum: "$amount" },
          totalFee: { $sum: "$platformFee" },
        },
      },
    ]);
    const releasedToYou = releasedAggregate[0]
      ? releasedAggregate[0].totalAmount - releasedAggregate[0].totalFee
      : 0;

    // Disputed — count + value of orders currently under dispute
    const disputedAggregate = await Conversation.aggregate([
      {
        $match: {
          sellerId: sellerObjectId,
          escrowStatus: "disputed",
          paidAt: dateFilter,
        },
      },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]);
    const disputedCount = disputedAggregate[0]?.count || 0;
    const disputedAmount = disputedAggregate[0]?.total || 0;

    // Refunded — count + value of orders refunded back to buyer
    const refundedAggregate = await Conversation.aggregate([
      {
        $match: {
          sellerId: sellerObjectId,
          escrowStatus: "refunded",
          paidAt: dateFilter,
        },
      },
      { $group: { _id: null, total: { $sum: "$amount" }, count: { $sum: 1 } } },
    ]);
    const refundedCount = refundedAggregate[0]?.count || 0;
    const refundedAmount = refundedAggregate[0]?.total || 0;

    res.json({
      storeVisits,
      orders,
      productsSold,
      totalSales,
      heldInEscrow,
      releasedToYou,
      disputedCount,
      disputedAmount,
      refundedCount,
      refundedAmount,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch analytics" });
  }
};

// the instant the Lagos day began, "daysAgo" days back (0 = today)
const startOfLagosDay = (daysAgo) => {
  const lagosNow = new Date(Date.now() + LAGOS_OFFSET_MS);
  const midnight = Date.UTC(lagosNow.getUTCFullYear(), lagosNow.getUTCMonth(), lagosNow.getUTCDate() - daysAgo);
  return new Date(midnight - LAGOS_OFFSET_MS);
};

const lagosDateKey = (instant) => new Date(instant.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 10);

// ── GET /api/analytics/overview?days=7|30|90 ──
// one call for the dashboard chart, the "orders to ship" card and the best sellers
const getDashboardOverview = async (req, res) => {
  try {
    const requested = Number(req.query.days);
    const days = [7, 30, 90].includes(requested) ? requested : 7;

    const sellerObjectId = new mongoose.Types.ObjectId(req.seller._id);
    const start = startOfLagosDay(days - 1);
    const dayFormat = { format: "%Y-%m-%d", timezone: TIME_ZONE };

    const [visitData, orderRows, toShip, bestSellers] = await Promise.all([
      // unique visitors: one person opening the store ten times counts once a day
      Analytics.aggregate([
        { $match: { sellerId: sellerObjectId, type: "store_visit", createdAt: { $gte: start } } },
        {
          $addFields: {
            day: { $dateToString: { ...dayFormat, date: "$createdAt" } },
            visitor: { $cond: [{ $eq: ["$sessionId", ""] }, { $toString: "$_id" }, "$sessionId"] },
          },
        },
        {
          $facet: {
            daily: [
              { $group: { _id: { day: "$day", visitor: "$visitor" } } },
              { $group: { _id: "$_id.day", visitors: { $sum: 1 } } },
            ],
            total: [{ $group: { _id: "$visitor" } }, { $count: "count" }],
          },
        },
      ]),

      Conversation.aggregate([
        { $match: { sellerId: sellerObjectId, status: "paid", paidAt: { $gte: start } } },
        {
          $group: {
            _id: { $dateToString: { ...dayFormat, date: "$paidAt" } },
            orders: { $sum: 1 },
            sales: { $sum: "$amount" },
          },
        },
      ]),

      // paid, not shipped yet, not cancelled
      Conversation.countDocuments({
        sellerId: sellerObjectId,
        status: "paid",
        orderStage: "payment_held",
        shippedAt: null,
        cancelledAt: null,
      }),

      Conversation.aggregate([
        { $match: { sellerId: sellerObjectId, status: "paid", paidAt: { $gte: start } } },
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
    ]);

    const visitsByDay = {};
    ((visitData[0] && visitData[0].daily) || []).forEach((row) => {
      visitsByDay[row._id] = row.visitors;
    });

    const ordersByDay = {};
    orderRows.forEach((row) => {
      ordersByDay[row._id] = row;
    });

    // every day appears, even with zero activity, so the chart has no gaps
    const series = [];
    for (let i = days - 1; i >= 0; i--) {
      const key = lagosDateKey(startOfLagosDay(i));
      series.push({
        date: key,
        visitors: visitsByDay[key] || 0,
        orders: ordersByDay[key] ? ordersByDay[key].orders : 0,
        sales: ordersByDay[key] ? ordersByDay[key].sales : 0,
      });
    }

    const visitors = (visitData[0] && visitData[0].total[0] && visitData[0].total[0].count) || 0;
    const orders = series.reduce((sum, point) => sum + point.orders, 0);
    const sales = series.reduce((sum, point) => sum + point.sales, 0);
    const conversion = visitors > 0 ? Math.min(100, Math.round((orders / visitors) * 1000) / 10) : 0;

    res.json({
      days,
      series,
      totals: { visitors, orders, sales, conversion },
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

module.exports = { trackStoreVisit, trackProductClick, getAnalyticsSummary, getDashboardOverview };