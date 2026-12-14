import { useState } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import styles from "./SalesChart.module.css";

const METRICS = [
    { key: "sales", label: "Sales", money: true },
    { key: "orders", label: "Orders", money: false },
    { key: "visitors", label: "Visitors", money: false },
];

const naira = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;
const compact = new Intl.NumberFormat("en-NG", { notation: "compact", maximumFractionDigits: 1 });

const parseDay = (date) => new Date(`${date.slice(0, 10)}T12:00:00`);

// "2026-12-14T15" is hour 15 of that day
const formatHour = (date) => {
    const hour = Number(date.slice(11));
    return `${hour % 12 || 12}${hour < 12 ? "am" : "pm"}`;
};

const formatTick = (date, hourly, count) => {
    if (hourly) return formatHour(date);
    return count <= 7
        ? parseDay(date).toLocaleDateString("en-NG", { weekday: "short" })
        : parseDay(date).toLocaleDateString("en-NG", { day: "numeric", month: "short" });
};

const formatFull = (date, hourly) => {
    const day = parseDay(date).toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short" });
    return hourly ? `${day}, ${formatHour(date)}` : day;
};

const ChartTooltip = ({ active, payload, metric, hourly }) => {
    if (!active || !payload || payload.length === 0) return null;

    const point = payload[0].payload;
    const value = point[metric.key];

    return (
        <div className={styles.tooltip}>
            <p className={styles.tooltipDate}>{formatFull(point.date, hourly)}</p>
            <p className={styles.tooltipValue}>{metric.money ? naira(value) : `${value} ${metric.label.toLowerCase()}`}</p>
        </div>
    );
};

const SalesChart = ({ overview }) => {
    const [metricKey, setMetricKey] = useState("sales");

    const metric = METRICS.find((item) => item.key === metricKey);
    const series = overview ? overview.series : [];
    const totals = overview ? overview.totals : null;
    const hourly = overview ? overview.hourly : false;
    const hasData = series.some((point) => point[metric.key] > 0);

    return (
        <div className={styles.card}>
            <div className={styles.tiles}>
                <div className={styles.tile}>
                    <span className={styles.tileLabel}>Visitors</span>
                    <span className={styles.tileValue}>{totals ? totals.visitors : "–"}</span>
                </div>

                <div className={styles.tile}>
                    <span className={styles.tileLabel}>Orders</span>
                    <span className={styles.tileValue}>{totals ? totals.orders : "–"}</span>
                </div>

                <div className={styles.tile}>
                    <span className={styles.tileLabel}>Visitors who bought</span>
                    <span className={styles.tileValue}>{totals ? `${totals.conversion}%` : "–"}</span>
                </div>
            </div>

            <div className={styles.header}>
                <p className={styles.title}>Performance</p>
                <div className={styles.segment}>
                    {METRICS.map((item) => (
                        <button
                            key={item.key}
                            className={item.key === metricKey ? `${styles.segBtn} ${styles.segActive}` : styles.segBtn}
                            onClick={() => setMetricKey(item.key)}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className={styles.chartBox}>
                {!overview ? (
                    <div className={styles.skeleton} />
                ) : !hasData ? (
                    <p className={styles.empty}>
                        {metricKey === "visitors"
                            ? "No visitors in this period. Share your store link to get started."
                            : "Nothing here in this period. It will show as soon as you get an order."}
                    </p>
                ) : (
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                            <defs>
                                <linearGradient id="brandFill" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#6c47ff" stopOpacity={0.25} />
                                    <stop offset="100%" stopColor="#6c47ff" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid vertical={false} stroke="#ebe8f5" strokeDasharray="3 3" />
                            <XAxis
                                dataKey="date"
                                tickFormatter={(date) => formatTick(date, hourly, series.length)}
                                tickLine={false}
                                axisLine={false}
                                interval={hourly ? 3 : series.length <= 7 ? 0 : Math.floor(series.length / 6)}
                                tick={{ fontSize: 11, fill: "#6b6880" }}
                            />
                            <YAxis
                                allowDecimals={false}
                                tickLine={false}
                                axisLine={false}
                                width={38}
                                tickFormatter={(value) => (metric.money ? `₦${compact.format(value)}` : compact.format(value))}
                                tick={{ fontSize: 11, fill: "#6b6880" }}
                            />
                            <Tooltip content={<ChartTooltip metric={metric} hourly={hourly} />} cursor={{ stroke: "#6c47ff", strokeOpacity: 0.2 }} />
                            <Area
                                type="monotone"
                                dataKey={metric.key}
                                stroke="#6c47ff"
                                strokeWidth={2}
                                fill="url(#brandFill)"
                                dot={series.length < 3}
                                activeDot={{ r: 4 }}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                )}
            </div>
        </div>
    );
};

export default SalesChart;