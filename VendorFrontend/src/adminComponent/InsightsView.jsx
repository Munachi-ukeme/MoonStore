import { useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { whatsappLink } from "../utils/whatsappLink";
import styles from "./InsightsView.module.css";

const naira = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;
const compact = new Intl.NumberFormat("en-NG", { notation: "compact", maximumFractionDigits: 1 });

// "2026-12" -> "Dec 26"
const monthLabel = (key) =>
    new Date(`${key}-15T12:00:00`).toLocaleDateString("en-NG", { month: "short", year: "2-digit" });

const METRICS = [
    { key: "gmv", label: "Sales (GMV)", money: true },
    { key: "revenue", label: "Our revenue", money: true },
    { key: "orders", label: "Orders", money: false },
    { key: "averageOrder", label: "Average order", money: true },
];

const Stat = ({ label, value, hint }) => (
    <div className={styles.stat}>
        <p className={styles.statLabel}>{label}</p>
        <p className={styles.statValue}>{value}</p>
        <p className={styles.statHint}>{hint}</p>
    </div>
);

const Section = ({ title, note, children }) => (
    <section className={styles.section}>
        <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>{title}</h2>
            {note ? <p className={styles.sectionNote}>{note}</p> : null}
        </div>
        {children}
    </section>
);

const BarLine = ({ label, count, total, detail }) => (
    <div className={styles.barRow}>
        <div className={styles.barText}>
            <span className={styles.barLabel}>{label}</span>
            <span className={styles.barDetail}>{detail}</span>
        </div>
        <progress className={styles.progress} value={count} max={total > 0 ? total : 1} />
    </div>
);

const retentionClass = (cell) => {
    if (!cell) return styles.cellNone;
    if (cell.percent >= 50) return styles.cellGood;
    if (cell.percent >= 25) return styles.cellMid;
    return styles.cellLow;
};

const RetentionCell = ({ cell }) => (
    <td className={`${styles.cell} ${retentionClass(cell)}`}>
        {cell ? (
            <span>
                <strong>{cell.percent}%</strong>
                <span className={styles.cellSub}> {cell.retained} sellers</span>
            </span>
        ) : (
            "–"
        )}
    </td>
);

const ChartTip = ({ active, payload, metric }) => {
    if (!active || !payload || payload.length === 0) return null;

    const point = payload[0].payload;
    const value = point[metric.key];

    return (
        <div className={styles.tip}>
            <p className={styles.tipDate}>{monthLabel(point.month)}</p>
            <p className={styles.tipValue}>{metric.money ? naira(value) : value}</p>
        </div>
    );
};

const ChurnTip = ({ active, payload }) => {
    if (!active || !payload || payload.length === 0) return null;

    const point = payload[0].payload;

    return (
        <div className={styles.tip}>
            <p className={styles.tipDate}>{monthLabel(point.month)}</p>
            <p className={styles.tipValue}>{point.deactivated} deactivated</p>
            <p className={styles.tipValue}>{point.deleted} deleted</p>
        </div>
    );
};

const InsightsView = ({ data }) => {
    const [metricKey, setMetricKey] = useState("gmv");

    const metric = METRICS.find((item) => item.key === metricKey);
    const thisMonth = data.monthly[data.monthly.length - 1];
    const retentionRows = data.retention.filter((row) => row.signups > 0);
    const churnTotal = data.churn.reduce((sum, row) => sum + row.deactivated + row.deleted, 0);
    const exitTotal = data.exit.reasons.reduce((sum, row) => sum + row.count, 0);
    const funnelTop = data.funnel[0].count;

    const activeChange = data.activeSellers.last30 - data.activeSellers.previous30;
    const activeHint =
        activeChange === 0
            ? `Same as the 30 days before (${data.activeSellers.previous30})`
            : `${activeChange > 0 ? "Up" : "Down"} ${Math.abs(activeChange)} from the 30 days before (${data.activeSellers.previous30})`;

    return (
        <div className={styles.view}>
            <Section title="Growth and money" note="Money numbers count every paid order, including orders refunded later.">
                <div className={styles.stats}>
                    <Stat label="Active sellers" value={data.activeSellers.last30} hint={activeHint} />
                    <Stat label="Sales this month" value={naira(thisMonth.gmv)} hint={`${thisMonth.orders} orders`} />
                    <Stat label="Our revenue this month" value={naira(thisMonth.revenue)} hint="Platform fees" />
                    <Stat label="Average order" value={naira(data.fees.averageOrder)} hint="Last 12 months" />
                </div>

                <div className={styles.card}>
                    <div className={styles.cardHead}>
                        <p className={styles.cardTitle}>Month by month</p>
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
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.monthly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                                <CartesianGrid vertical={false} stroke="#ebe8f5" strokeDasharray="3 3" />
                                <XAxis
                                    dataKey="month"
                                    tickFormatter={monthLabel}
                                    tickLine={false}
                                    axisLine={false}
                                    interval="preserveStartEnd"
                                    tick={{ fontSize: 11, fill: "#6b6880" }}
                                />
                                <YAxis
                                    allowDecimals={false}
                                    tickLine={false}
                                    axisLine={false}
                                    width={44}
                                    tickFormatter={(value) => (metric.money ? `₦${compact.format(value)}` : compact.format(value))}
                                    tick={{ fontSize: 11, fill: "#6b6880" }}
                                />
                                <Tooltip content={<ChartTip metric={metric} />} cursor={{ fill: "#f1edff" }} />
                                <Bar dataKey={metric.key} fill="#6c47ff" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className={styles.card}>
                    <p className={styles.cardTitle}>How often the fee limits apply (last 12 months)</p>
                    <BarLine
                        label={`At the ${naira(data.fees.minimum)} minimum`}
                        count={data.fees.atMinimum}
                        total={data.fees.orders}
                        detail={`${data.fees.atMinimum} orders · ${data.fees.atMinimumPercent}%`}
                    />
                    <BarLine
                        label={`At the ${naira(data.fees.maximum)} maximum`}
                        count={data.fees.atMaximum}
                        total={data.fees.orders}
                        detail={`${data.fees.atMaximum} orders · ${data.fees.atMaximumPercent}%`}
                    />
                    <p className={styles.cardNote}>
                        The minimum applies to small orders and the maximum to large ones. A big share at either end shows where the 4% fee is not what sellers actually pay.
                    </p>
                </div>
            </Section>

            <Section title="Seller health">
                <div className={styles.card}>
                    <p className={styles.cardTitle}>Still selling after signing up</p>
                    {retentionRows.length === 0 ? (
                        <p className={styles.empty}>No sellers have signed up yet.</p>
                    ) : (
                        <div className={styles.tableWrap}>
                            <table className={styles.table}>
                                <thead>
                                    <tr>
                                        <th>Signed up in</th>
                                        <th>Sellers</th>
                                        <th>1 month later</th>
                                        <th>2 months later</th>
                                        <th>3 months later</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {retentionRows.map((row) => (
                                        <tr key={row.month}>
                                            <td>{monthLabel(row.month)}</td>
                                            <td>{row.signups}</td>
                                            <RetentionCell cell={row.after1} />
                                            <RetentionCell cell={row.after2} />
                                            <RetentionCell cell={row.after3} />
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <p className={styles.cardNote}>
                        A seller counts as still selling if they made at least one sale in that calendar month. A dash means the month is not finished yet.
                    </p>
                </div>

                <div className={styles.twoCols}>
                    <div className={styles.card}>
                        <p className={styles.cardTitle}>New sellers and their first sale (last 90 days)</p>
                        <div className={styles.miniStats}>
                            <Stat label="Signed up" value={data.firstSale.signups} hint="In the last 90 days" />
                            <Stat
                                label="Made a sale"
                                value={`${data.firstSale.madeSalePercent}%`}
                                hint={`${data.firstSale.madeSale} sellers`}
                            />
                            <Stat
                                label="Time to first sale"
                                value={`${data.firstSale.medianDays} days`}
                                hint="Middle value"
                            />
                            <Stat
                                label="Waiting over 14 days"
                                value={data.firstSale.stillWaitingOver14Days}
                                hint="No sale yet"
                            />
                        </div>
                    </div>

                    <div className={styles.card}>
                        <p className={styles.cardTitle}>Where sellers get stuck</p>
                        {data.funnel.map((step, index) => (
                            <BarLine
                                key={step.step}
                                label={step.step}
                                count={step.count}
                                total={funnelTop}
                                detail={
                                    index === 0
                                        ? `${step.count} sellers`
                                        : `${step.count} sellers · ${funnelTop > 0 ? Math.round((step.count / funnelTop) * 100) : 0}% of signups`
                                }
                            />
                        ))}
                    </div>
                </div>

                <div className={styles.card}>
                    <p className={styles.cardTitle}>Top sellers (last 12 months)</p>
                    {data.topSellers.sellers.length === 0 ? (
                        <p className={styles.empty}>No sales in the last 12 months.</p>
                    ) : (
                        <div>
                            <p className={styles.callout}>
                                The top 3 sellers make {data.topSellers.top3Share}% of all sales
                                {data.topSellers.top3Share >= 60 ? ". Losing one of them would hurt." : "."}
                            </p>
                            <div className={styles.tableWrap}>
                                <table className={styles.table}>
                                    <thead>
                                        <tr>
                                            <th>#</th>
                                            <th>Seller</th>
                                            <th>Sales</th>
                                            <th>Orders</th>
                                            <th>Share</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data.topSellers.sellers.map((seller, index) => (
                                            <tr key={`${seller.businessName}-${index}`}>
                                                <td>{index + 1}</td>
                                                <td>{seller.businessName}</td>
                                                <td>{naira(seller.gmv)}</td>
                                                <td>{seller.orders}</td>
                                                <td>{seller.share}%</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>

                <div className={styles.card}>
                    <p className={styles.cardTitle}>Sellers to call</p>
                    <p className={styles.cardNote}>
                        Active sellers with no sale for {data.atRisk.fromDays} days or more. Biggest sellers first.
                        {data.atRisk.count > data.atRisk.sellers.length ? ` Showing ${data.atRisk.sellers.length} of ${data.atRisk.count}.` : ""}
                    </p>
                    {data.atRisk.sellers.length === 0 ? (
                        <p className={styles.empty}>Nobody is quiet right now.</p>
                    ) : (
                        <div className={styles.tableWrap}>
                            <table className={styles.table}>
                                <thead>
                                    <tr>
                                        <th>Seller</th>
                                        <th>Days since last sale</th>
                                        <th>Sales (12 months)</th>
                                        <th>Contact</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.atRisk.sellers.map((seller) => (
                                        <tr key={`${seller.businessName}-${seller.whatsappNumber}`}>
                                            <td>{seller.businessName}</td>
                                            <td>{seller.daysSinceSale}</td>
                                            <td>{naira(seller.gmv)}</td>
                                            <td>
                                                <a
                                                    className={styles.link}
                                                    href={whatsappLink(seller.whatsappNumber)}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                >
                                                    WhatsApp
                                                </a>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </Section>

            <Section title="Buyers">
                <div className={styles.stats}>
                    <Stat
                        label="Chats that became paid orders"
                        value={`${data.chat.percent}%`}
                        hint={`${data.chat.paid} paid of ${data.chat.started} chats, last 90 days`}
                    />
                    <Stat
                        label="Buyers who came back"
                        value={`${data.repeatBuyers.percent}%`}
                        hint={`${data.repeatBuyers.repeat} of ${data.repeatBuyers.buyers} buyers paid 2 or more times`}
                    />
                    <Stat
                        label="Average rating"
                        value={data.reviews.total > 0 ? `${data.reviews.average} / 5` : "–"}
                        hint={`${data.reviews.total} reviews`}
                    />
                    <Stat
                        label="Orders that got a review"
                        value={`${data.reviews.percent}%`}
                        hint={`${data.reviews.total} of ${data.reviews.completedOrders} completed orders`}
                    />
                </div>
            </Section>

            <Section title="Why sellers leave">
                <div className={styles.twoCols}>
                    <div className={styles.card}>
                        <p className={styles.cardTitle}>Reasons given when deleting</p>
                        {exitTotal === 0 ? (
                            <p className={styles.empty}>No reasons yet. They appear when sellers delete their account with the new form.</p>
                        ) : (
                            data.exit.reasons.map((reason) => (
                                <BarLine
                                    key={reason.key}
                                    label={reason.label}
                                    count={reason.count}
                                    total={exitTotal}
                                    detail={`${reason.count}`}
                                />
                            ))
                        )}
                        {data.exit.older > 0 ? (
                            <p className={styles.cardNote}>{data.exit.older} older surveys have no reason to choose from, so they are not counted here.</p>
                        ) : null}
                    </div>

                    <div className={styles.card}>
                        <p className={styles.cardTitle}>Sellers lost each month</p>
                        {churnTotal === 0 ? (
                            <p className={styles.empty}>Nothing recorded yet. Counting started the day the events log went live.</p>
                        ) : (
                            <div className={styles.chartBoxSmall}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={data.churn} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                                        <CartesianGrid vertical={false} stroke="#ebe8f5" strokeDasharray="3 3" />
                                        <XAxis
                                            dataKey="month"
                                            tickFormatter={monthLabel}
                                            tickLine={false}
                                            axisLine={false}
                                            interval="preserveStartEnd"
                                            tick={{ fontSize: 11, fill: "#6b6880" }}
                                        />
                                        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} tick={{ fontSize: 11, fill: "#6b6880" }} />
                                        <Tooltip content={<ChurnTip />} cursor={{ fill: "#f1edff" }} />
                                        <Bar dataKey="deactivated" stackId="lost" fill="#d97706" />
                                        <Bar dataKey="deleted" stackId="lost" fill="#dc2626" radius={[4, 4, 0, 0]} />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        )}
                        <p className={styles.cardNote}>Orange: deactivated. Red: deleted.</p>
                    </div>
                </div>

                {data.exit.latest.length > 0 ? (
                    <div className={styles.card}>
                        <p className={styles.cardTitle}>Latest words from sellers who left</p>
                        <div className={styles.notes}>
                            {data.exit.latest.map((survey) => (
                                <div key={survey._id} className={styles.note}>
                                    <p className={styles.noteName}>
                                        {survey.businessName}
                                        <span className={styles.noteDate}> · {new Date(survey.createdAt).toLocaleDateString("en-NG")}</span>
                                    </p>
                                    <p className={styles.noteText}>{survey.reason}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                ) : null}
            </Section>
        </div>
    );
};

export default InsightsView;