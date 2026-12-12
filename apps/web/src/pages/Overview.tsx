import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { SalesProfitChart } from "../components/charts/SalesProfitChart";
import { TrajectoryChart } from "../components/charts/TrajectoryChart";
import { Icon } from "../components/Icon";
import { Badge, Card, PageLoader, SectionLabel } from "../components/ui";
import { useData } from "../context/DataContext";
import { classNames, formatINR, formatLakh, formatSignedINR } from "../lib/format";

function statusTone(status: string): "emerald" | "amber" | "red" {
  if (status === "LOSS RISK") return "red";
  if (status === "PACE GAP") return "amber";
  return "emerald";
}

export function OverviewPage() {
  const { overview, customers, inventory, loading, error, loadOverview } = useData();
  const navigate = useNavigate();
  const [speed, setSpeed] = useState<number | null>(null);

  useEffect(() => {
    if (overview && speed === null) setSpeed(overview.kpis.daily_sales);
  }, [overview, speed]);

  const runRate = overview?.forecast.daily_run_rate ?? 0;

  useEffect(() => {
    if (speed === null || !overview) return;
    if (Math.abs(speed - runRate) < 1) return;
    const handle = window.setTimeout(() => {
      void loadOverview(speed).catch(() => undefined);
    }, 280);
    return () => window.clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speed]);

  if (loading && !overview) return <PageLoader label="Loading live store telemetry…" />;
  if (error && !overview) {
    return (
      <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/20 text-sm text-red-500">
        {error}
      </div>
    );
  }
  if (!overview) return null;

  const { kpis, forecast, runway, deadstock, sales_series, trajectory, prescriptions } = overview;
  const store = overview.store;
  const repeatPct =
    customers.length > 0
      ? Math.round(
          (customers.filter((customer) => customer.visits >= 2).length / customers.length) * 100
        )
      : 0;
  const salesDelta =
    kpis.daily_target > 0 ? ((kpis.daily_sales - kpis.daily_target) / kpis.daily_target) * 100 : 0;
  const fixedMonthly =
    (store.fixed_daily_overhead ?? 0) * (forecast.days_in_month || 30);
  const isSimulating = speed !== null && Math.abs(speed - kpis.daily_sales) >= 250;
  const tone = statusTone(forecast.status);
  const projectedColor = tone === "red" ? "text-red-500" : "text-emerald-500";
  const restockAlerts = inventory.filter((item) => item.stock_status !== "healthy");
  const outOfStock = restockAlerts.filter((item) => item.stock_status === "out").length;

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-5 hover:border-zinc-300 dark:hover:border-obsidian-600 transition">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Today's Live Sales
            </span>
            <Icon name="indian-rupee" className="w-4 h-4 text-brand" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display font-bold text-2xl text-zinc-900 dark:text-white font-mono tabular-nums">
              {formatINR(kpis.daily_sales)}
            </h2>
            <Badge tone={salesDelta >= 0 ? "emerald" : "amber"}>
              {salesDelta >= 0 ? "+" : ""}
              {salesDelta.toFixed(1)}%
            </Badge>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2">
            Goal {formatINR(kpis.daily_target)} •{" "}
            <span className="font-mono text-zinc-700 dark:text-zinc-300">{kpis.tx_count}</span> bills
          </p>
        </Card>

        <Card className="p-5 hover:border-zinc-300 dark:hover:border-obsidian-600 transition">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Today's Net Profit
            </span>
            <Icon name="wallet" className="w-4 h-4 text-zinc-400" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <h2
              className={classNames(
                "font-display font-bold text-2xl font-mono tabular-nums",
                kpis.daily_profit >= 0 ? "text-emerald-500" : "text-red-500"
              )}
            >
              {formatSignedINR(kpis.daily_profit)}
            </h2>
            <Badge tone="brand">{kpis.daily_margin_pct}%</Badge>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2">
            Net after COGS &amp; {formatINR(store.fixed_daily_overhead ?? 0)} overhead
          </p>
        </Card>

        <Card className="p-5 hover:border-zinc-300 dark:hover:border-obsidian-600 transition">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Inventory &amp; Velocity
            </span>
            <Icon name="layers" className="w-4 h-4 text-zinc-400" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display font-bold text-2xl text-zinc-900 dark:text-white font-mono tabular-nums">
              {kpis.stock_units} Units
            </h2>
            <Badge tone={kpis.slow_count > 0 ? "amber" : "emerald"}>
              {kpis.slow_count > 0 ? `${kpis.slow_count} Slow` : "Optimal"}
            </Badge>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2">
            Value{" "}
            <span className="font-mono text-zinc-700 dark:text-zinc-300">
              {formatINR(kpis.stock_value)}
            </span>
          </p>
        </Card>

        <Card className="p-5 hover:border-zinc-300 dark:hover:border-obsidian-600 transition">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Customer Rating
            </span>
            <Icon name="star" className="w-4 h-4 text-brand" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display font-bold text-2xl text-zinc-900 dark:text-white font-mono tabular-nums">
              {kpis.rating.toFixed(1)} ★
            </h2>
            <Badge tone="zinc">{repeatPct}% Repeat</Badge>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2">
            <span className="font-mono text-zinc-700 dark:text-zinc-300">{kpis.review_count}</span>{" "}
            verified POS buyers
          </p>
        </Card>
      </section>

      {restockAlerts.length > 0 && (
        <Card className="p-4 border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20 flex items-center justify-center shrink-0">
              <Icon name="bell-ring" className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                {restockAlerts.length} SKU{restockAlerts.length === 1 ? "" : "s"} need restocking
                {outOfStock > 0 ? ` · ${outOfStock} out of stock` : ""}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {restockAlerts
                  .slice(0, 3)
                  .map((item) => `${item.name} (${item.stock} left)`)
                  .join(" · ")}
              </p>
            </div>
          </div>
          <button
            onClick={() => navigate("/inventory?filter=restock")}
            className="shrink-0 px-3.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500 hover:text-white text-amber-600 dark:text-amber-400 border border-amber-500/25 text-xs font-semibold flex items-center gap-2 transition"
          >
            Review restock plan
            <Icon name="chevron-right" className="w-3.5 h-3.5" />
          </button>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <SectionLabel>30-Day Revenue Forecast</SectionLabel>
              <h3 className="font-display font-bold text-lg text-zinc-900 dark:text-white mt-0.5">
                Monthly Trajectory &amp; Goal Pacing
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                Day {forecast.day_of_month} / {forecast.days_in_month}
              </span>
              <Badge tone={tone} className="font-semibold">
                {forecast.status}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800/70 border border-zinc-200 dark:border-obsidian-700">
              <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                <span>Projected 30-Day Revenue</span>
                <span className="font-mono text-brand font-semibold">
                  {forecast.pace_pct.toFixed(0)}% of Goal
                </span>
              </div>
              <div className="flex items-baseline justify-between mt-1 gap-2">
                <span className="font-display font-bold text-2xl text-zinc-900 dark:text-white font-mono tabular-nums">
                  {formatINR(forecast.projected_revenue)}
                </span>
                <span
                  className={classNames(
                    "text-[11px] font-mono font-medium",
                    forecast.target_diff >= 0 ? "text-emerald-500" : "text-amber-500"
                  )}
                >
                  {formatSignedINR(forecast.target_diff)} vs goal
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800/70 border border-zinc-200 dark:border-obsidian-700">
              <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                <span>Projected Monthly Net Profit</span>
                <span className="font-mono text-zinc-500">{formatINR(fixedMonthly)} fixed cost</span>
              </div>
              <div className="flex items-baseline justify-between mt-1 gap-2">
                <span
                  className={classNames(
                    "font-display font-bold text-2xl font-mono tabular-nums",
                    projectedColor
                  )}
                >
                  {formatSignedINR(forecast.projected_profit)}
                </span>
                <span className="text-[11px] font-mono text-zinc-500">
                  {forecast.net_margin_pct}% net
                </span>
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-zinc-50/70 dark:bg-obsidian-950/60 border border-zinc-200 dark:border-obsidian-700">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              <div className="flex items-center gap-3.5">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-brand inline-block rounded" /> Actual (D1–
                  {forecast.day_of_month})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 border-t-2 border-dashed border-brand inline-block" />{" "}
                  Projected
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3 border-t border-dotted border-zinc-500 inline-block" /> Goal
                </span>
              </div>
              <span
                className={classNames(
                  "font-mono text-[10px]",
                  forecast.goal_cross_day ? "text-emerald-500" : "text-amber-500"
                )}
              >
                {forecast.goal_cross_day
                  ? `Crosses Goal: Day ${forecast.goal_cross_day}`
                  : `Short of Goal by ${formatLakh(Math.abs(forecast.target_diff)).replace("₹", "₹")}`}
              </span>
            </div>
            <TrajectoryChart trajectory={trajectory} isLossRisk={tone === "red"} />
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-zinc-500 dark:text-zinc-400">Monthly Goal Runway</span>
              <span className="font-mono text-zinc-600 dark:text-zinc-300">
                <span className="text-brand font-semibold">{formatLakh(runway.earned)}</span> earned +{" "}
                <span className="font-semibold">{formatLakh(runway.projected_earned)}</span> projected
              </span>
            </div>
            <div className="relative h-2.5 w-full rounded-full bg-zinc-200 dark:bg-obsidian-800">
              <div className="h-full w-full rounded-full overflow-hidden flex">
                <div
                  className="h-full bg-brand transition-all duration-500"
                  style={{ width: `${runway.earned_pct}%` }}
                />
                <div
                  className="h-full bg-projected-stripe transition-all duration-500"
                  style={{ width: `${runway.projected_pct}%` }}
                />
              </div>
              <div
                className="absolute -top-1 bottom-[-4px] w-0.5 bg-zinc-900 dark:bg-white rounded-full"
                style={{ left: `${runway.goal_pct}%` }}
                title={`${formatINR(runway.goal)} Monthly Goal`}
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono text-zinc-500">
              <span>₹0</span>
              <span className="text-zinc-700 dark:text-zinc-300 font-semibold">
                Goal {formatLakh(runway.goal)}
              </span>
              <span>{formatLakh(runway.scale_max)}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 mt-4">
            <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800/60 border border-zinc-200 dark:border-obsidian-700">
              <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                Needed / Day
              </span>
              <p className="font-mono font-semibold text-xs sm:text-sm text-zinc-900 dark:text-white mt-0.5 tabular-nums">
                {formatINR(forecast.needed_daily)}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800/60 border border-zinc-200 dark:border-obsidian-700">
              <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                Stock Turnover
              </span>
              <p className="font-mono font-semibold text-xs sm:text-sm text-zinc-900 dark:text-white mt-0.5 tabular-nums">
                {overview.stock_turnover}x / mo
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800/60 border border-zinc-200 dark:border-obsidian-700">
              <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                Break-Even
              </span>
              <p
                className={classNames(
                  "font-mono font-semibold text-xs sm:text-sm mt-0.5",
                  tone === "red" ? "text-red-500" : "text-emerald-500"
                )}
              >
                {forecast.break_even_day ? `Cleared Day ${forecast.break_even_day}` : "At Risk"}
              </p>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-zinc-200 dark:border-obsidian-700">
            <div className="flex items-center justify-between text-xs mb-2">
              <label
                htmlFor="velocity-slider"
                className="font-medium text-zinc-600 dark:text-zinc-300 flex items-center gap-2"
              >
                <Icon name="sliders-horizontal" className="w-3.5 h-3.5 text-brand" />
                <span>Simulate Daily Run-Rate</span>
              </label>
              <div className="flex items-center gap-2">
                {isSimulating && (
                  <button
                    onClick={() => {
                      setSpeed(kpis.daily_sales);
                      void loadOverview().catch(() => undefined);
                    }}
                    className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-200 dark:bg-obsidian-800 text-zinc-600 dark:text-zinc-300 hover:text-brand transition"
                  >
                    Reset Live
                  </button>
                )}
                <span className="font-mono font-semibold text-brand tabular-nums">
                  {formatINR(speed ?? kpis.daily_sales)} / day
                </span>
              </div>
            </div>
            <input
              id="velocity-slider"
              type="range"
              min={8000}
              max={50000}
              step={500}
              value={speed ?? kpis.daily_sales}
              onChange={(event) => setSpeed(Number(event.target.value))}
              className="w-full brand-slider"
            />
            <div className="flex justify-between text-[10px] font-mono text-zinc-500 mt-1.5">
              <span>₹8k Loss</span>
              <span>₹18k Break-Even</span>
              <span>₹25k Target</span>
              <span>₹50k Peak</span>
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <SectionLabel>Live Prescriptions</SectionLabel>
                <h3 className="font-display font-bold text-base text-zinc-900 dark:text-white mt-0.5">
                  AI Growth Prescriptions
                </h3>
              </div>
              <Badge tone="zinc">{prescriptions.length} Active</Badge>
            </div>
            <div className="space-y-3">
              {prescriptions.map((tip) => (
                <div
                  key={tip.title}
                  className="p-3.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800/60 border border-zinc-200 dark:border-obsidian-700 hover:border-zinc-300 dark:hover:border-obsidian-600 transition"
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-semibold text-xs text-zinc-900 dark:text-white flex items-center gap-2">
                      <Icon name={tip.icon} className="w-3.5 h-3.5 text-brand" /> {tip.title}
                    </span>
                    <Badge tone="brand" className="shrink-0">
                      {tip.badge}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    {tip.desc}
                  </p>
                  <button
                    onClick={() => navigate(tip.action_route)}
                    className="mt-2 text-[11px] font-semibold text-brand hover:underline"
                  >
                    {tip.action_label} →
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 p-3.5 rounded-xl bg-brand/10 border border-brand/25 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-mono uppercase text-brand font-semibold">
                Dead-Stock Alert
              </p>
              <p className="text-xs font-medium text-zinc-900 dark:text-white truncate mt-0.5">
                {deadstock.message}
              </p>
            </div>
            <button
              onClick={() => navigate("/inventory?filter=clearance")}
              className="shrink-0 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold text-xs transition"
            >
              Clear Stock →
            </button>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <h3 className="font-display font-bold text-base text-zinc-900 dark:text-white">
                Daily Sales vs Net Profit
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                7-day POS &amp; synced store revenue trend
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-brand inline-block" /> Sales
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-zinc-400 dark:bg-zinc-600 inline-block" />{" "}
                Net Profit
              </span>
            </div>
          </div>
          <SalesProfitChart series={sales_series} />
        </Card>

        <Card className="lg:col-span-5 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display font-bold text-base text-zinc-900 dark:text-white">
                  Live Purchases
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Direct POS &amp; synced bills</p>
              </div>
              <button
                onClick={() => navigate("/pos?new=1")}
                className="text-xs font-semibold text-brand hover:underline"
              >
                + Add Bill
              </button>
            </div>
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {overview.recent_purchases.map((purchase) => (
                <div
                  key={purchase.id}
                  className="p-3 rounded-xl bg-zinc-50 dark:bg-obsidian-800/60 border border-zinc-200 dark:border-obsidian-700 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-xs text-zinc-900 dark:text-white truncate">
                      {purchase.customer}{" "}
                      <span className="font-normal text-zinc-400 font-mono text-[10px]">
                        {purchase.time}
                      </span>
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {purchase.qty}x {purchase.item}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono font-semibold text-xs text-zinc-900 dark:text-white tabular-nums">
                      {formatINR(purchase.amount)}
                    </p>
                    <p className="font-mono text-[10px] text-emerald-500 tabular-nums">
                      +{formatINR(purchase.profit)}
                    </p>
                  </div>
                </div>
              ))}
              {overview.recent_purchases.length === 0 && (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  No bills yet today — record a sale from the POS counter.
                </p>
              )}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-zinc-200 dark:border-obsidian-700 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Auto-matched to loyalty CRM</span>
            <button
              onClick={() => navigate("/customers")}
              className="font-semibold text-brand hover:underline"
            >
              View Customers →
            </button>
          </div>
        </Card>
      </div>

      <p className="text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500 px-1">
        {overview.disclaimer}
      </p>
    </div>
  );
}
