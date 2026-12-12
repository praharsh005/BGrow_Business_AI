import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Icon, Spinner } from "../components/Icon";
import {
  Badge,
  Button,
  Card,
  Label,
  Modal,
  PageLoader,
  SectionLabel,
  numberInputClass,
} from "../components/ui";
import { useCopilot } from "../context/CopilotContext";
import { useData } from "../context/DataContext";
import { useToast } from "../context/ToastContext";
import { api } from "../lib/api";
import { classNames, formatINR, formatLakh } from "../lib/format";
import type {
  FinanceInputs,
  PricingInputs,
  PricingResult,
  Scheme,
  SchemeDossier,
} from "../lib/types";

type SubTab = "health" | "newbiz" | "schemes";

const SUB_TABS: Array<[SubTab, string]> = [
  ["health", "Business Health"],
  ["newbiz", "New Venture Pricing"],
  ["schemes", "MSME Schemes"],
];

const DEFAULT_PRICING: PricingInputs = {
  category: "Retail Apparel & Ethnic Boutique",
  investment: 850000,
  rent: 28000,
  workers: 3,
  wage_per_worker: 14000,
  overheads: 12000,
  unit_cost: 550,
  monthly_units: 420,
  target_profit: 65000,
};

const STRUCTURE_ROWS = [
  {
    key: "restock" as const,
    label: "1. Fast-Moving Restock Pool",
    pct: 52,
    color: "bg-brand",
    hint: "Prioritize Linen Festive Shirts & Ethnic Sets (high turnover velocity).",
  },
  {
    key: "fixed_operations" as const,
    label: "2. Fixed Operations & Staff Payroll",
    pct: 18,
    color: "bg-zinc-500 dark:bg-zinc-400",
    hint: "Rent, utilities, POS incentives & WhatsApp remarketing budget.",
  },
  {
    key: "debt_and_tax" as const,
    label: "3. Debt Refinance & GST Sinking Fund",
    pct: 12,
    color: "bg-amber-500",
    hint: "Route this bucket to EMI + quarterly GST before discretionary spend.",
  },
  {
    key: "retained_profit" as const,
    label: "4. Net Retained Profit & Surplus",
    pct: 18,
    color: "bg-emerald-500",
    hint: "Liquid reserve for bulk festive pre-booking supplier discounts.",
  },
];

export function FinancePage() {
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get("tab") as SubTab | null) || "health";
  const [subTab, setSubTab] = useState<SubTab>(
    SUB_TABS.some(([value]) => value === initialTab) ? initialTab : "health"
  );

  useEffect(() => {
    const requested = searchParams.get("tab") as SubTab | null;
    if (requested && SUB_TABS.some(([value]) => value === requested)) {
      setSubTab(requested);
    }
  }, [searchParams]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap p-1 rounded-xl bg-zinc-200/70 dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 gap-1">
          {SUB_TABS.map(([value, label]) => (
            <button
              key={value}
              onClick={() => setSubTab(value)}
              className={classNames(
                "px-4 py-1.5 rounded-lg text-xs transition",
                subTab === value
                  ? "font-semibold bg-white dark:bg-obsidian-800 text-zinc-900 dark:text-white shadow-sm"
                  : "font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <AskCopilotButton />
      </div>

      {subTab === "health" && <HealthPanel onExploreSchemes={() => setSubTab("schemes")} />}
      {subTab === "newbiz" && <NewBizPanel onExploreSchemes={() => setSubTab("schemes")} />}
      {subTab === "schemes" && <SchemesPanel />}
    </div>
  );
}

function AskCopilotButton() {
  const { openCopilot, send } = useCopilot();
  return (
    <button
      onClick={() => {
        openCopilot();
        void send("Analyze my current financial structure and tell me how to reduce my loan interest.");
      }}
      className="text-xs font-semibold text-brand hover:underline flex items-center gap-1.5"
    >
      <Icon name="bot" className="w-3.5 h-3.5" /> Ask AI about your financial structure
    </button>
  );
}

/* --------------------------------------------------------- health sub-tab */
function HealthPanel({ onExploreSchemes }: { onExploreSchemes: () => void }) {
  const { finance, saveFinanceInputs } = useData();
  const { toast } = useToast();
  const { openCopilot, send } = useCopilot();
  const [inputs, setInputs] = useState<FinanceInputs | null>(null);
  const [saving, setSaving] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (finance && !inputs) {
      setInputs({ ...finance.inputs });
    }
  }, [finance, inputs]);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const commit = (next: FinanceInputs) => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      setSaving(true);
      try {
        await saveFinanceInputs(next);
      } catch (caught) {
        toast(caught instanceof Error ? caught.message : "Could not save inputs.", "alert-triangle");
      } finally {
        setSaving(false);
      }
    }, 500);
  };

  const update = (key: keyof FinanceInputs, value: number | boolean | null) => {
    setInputs((current) => {
      if (!current) return current;
      const next = { ...current, [key]: value };
      commit(next);
      return next;
    });
  };

  const syncLive = async () => {
    if (!finance || !inputs) return;
    const next = {
      ...inputs,
      present_rev: finance.live_revenue,
      manual_override: false,
    };
    setInputs(next);
    setSaving(true);
    try {
      await saveFinanceInputs(next);
      toast("Synced present revenue to the live run-rate", "refresh-cw");
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not sync.", "alert-triangle");
    } finally {
      setSaving(false);
    }
  };

  if (!finance || !inputs) return <PageLoader label="Scoring your business health…" />;

  const score = finance.health_score;
  const structure = finance.structure;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <Card className="lg:col-span-6 p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <SectionLabel>Past vs Present Diagnostic</SectionLabel>
            <h3 className="font-display font-bold text-base text-zinc-900 dark:text-white mt-0.5">
              Business Trajectory Inputs
            </h3>
          </div>
          <button
            onClick={() => void syncLive()}
            className="px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 dark:bg-obsidian-800 dark:hover:bg-obsidian-700 text-zinc-700 dark:text-zinc-200 text-xs font-medium border border-zinc-200 dark:border-obsidian-700 transition flex items-center gap-1.5"
          >
            <Icon name="refresh-cw" className="w-3 h-3 text-brand" /> Sync Live Run-Rate
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-obsidian-800/60 border border-zinc-200 dark:border-obsidian-700 space-y-3">
            <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
              <Icon name="history" className="w-3.5 h-3.5" /> Last Year Baseline
            </span>
            <div>
              <Label className="mb-1">Past Avg Monthly Rev (₹)</Label>
              <input
                type="number"
                value={inputs.past_rev}
                onChange={(event) => update("past_rev", Number(event.target.value))}
                className={numberInputClass}
              />
            </div>
            <div>
              <Label className="mb-1">Past Net Margin (%)</Label>
              <input
                type="number"
                value={inputs.past_margin}
                step={0.5}
                onChange={(event) => update("past_margin", Number(event.target.value))}
                className={numberInputClass}
              />
            </div>
            <div>
              <Label className="mb-1">High-Cost Debt (₹)</Label>
              <input
                type="number"
                value={inputs.past_debt}
                step={10000}
                onChange={(event) => update("past_debt", Number(event.target.value))}
                className={numberInputClass}
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-obsidian-800/60 border border-brand/40 space-y-3">
            <span className="text-[11px] font-mono uppercase tracking-wider text-brand flex items-center gap-1.5">
              <Icon name="activity" className="w-3.5 h-3.5" /> Present Live Pace
            </span>
            <div>
              <Label className="mb-1">Projected Monthly Rev (₹)</Label>
              <input
                type="number"
                value={Math.round(inputs.present_rev ?? finance.live_revenue)}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setInputs((current) => {
                    if (!current) return current;
                    const next = { ...current, present_rev: value, manual_override: true };
                    commit(next);
                    return next;
                  });
                }}
                className={classNames(numberInputClass, "font-bold text-brand")}
              />
            </div>
            <div>
              <Label className="mb-1">Operating Margin (%)</Label>
              <input
                type="number"
                value={inputs.present_margin}
                step={0.5}
                onChange={(event) => update("present_margin", Number(event.target.value))}
                className={classNames(numberInputClass, "font-bold")}
              />
            </div>
            <div>
              <Label className="mb-1">Current Debt Rate (% p.a.)</Label>
              <input
                type="number"
                value={inputs.debt_rate}
                step={0.1}
                onChange={(event) => update("debt_rate", Number(event.target.value))}
                className={numberInputClass}
              />
            </div>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-zinc-900 dark:bg-obsidian-950 border border-brand/35 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-brand">
              Composite AI Health Score
            </span>
            <div className="flex items-baseline gap-3 mt-1">
              <span className="font-display font-extrabold text-3xl font-mono tabular-nums">
                {score} / 100
              </span>
              <span
                className={classNames(
                  "text-[11px] font-mono px-2 py-0.5 rounded border",
                  finance.growth_pct >= 0
                    ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/25"
                    : "bg-red-500/15 text-red-400 border-red-500/25"
                )}
              >
                {finance.growth_pct >= 0 ? "+" : ""}
                {finance.growth_pct.toFixed(1)}% YoY
              </span>
              {saving && <Spinner className="w-3.5 h-3.5 text-brand" />}
            </div>
            <p className="text-xs text-zinc-400 mt-1.5">{finance.verdict}</p>
          </div>
          <button
            onClick={onExploreSchemes}
            className="shrink-0 px-3.5 py-2 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition"
          >
            View Schemes →
          </button>
        </div>

        <p className="text-[11px] text-zinc-400 dark:text-zinc-500">{finance.disclaimer}</p>
      </Card>

      <Card className="lg:col-span-6 p-6 flex flex-col justify-between gap-5">
        <div>
          <SectionLabel>Capital Allocation Blueprint</SectionLabel>
          <h3 className="font-display font-bold text-base text-zinc-900 dark:text-white mt-0.5">
            Recommended Monthly Structure Plan
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Live cash-flow split based on{" "}
            <span className="font-mono text-zinc-700 dark:text-zinc-300">
              {formatINR(finance.present_rev)}/mo
            </span>{" "}
            run-rate
          </p>

          <div className="mt-5 space-y-3">
            {STRUCTURE_ROWS.map((row) => (
              <div
                key={row.key}
                className={classNames(
                  "p-3.5 rounded-xl border",
                  row.key === "retained_profit"
                    ? "bg-emerald-500/5 border-emerald-500/20"
                    : "bg-zinc-50 dark:bg-obsidian-800/60 border-zinc-200 dark:border-obsidian-700"
                )}
              >
                <div className="flex justify-between items-center text-xs font-semibold mb-1.5 gap-2">
                  <span className="text-zinc-800 dark:text-zinc-200">
                    {row.label} ({row.pct}%)
                  </span>
                  <span
                    className={classNames(
                      "font-mono tabular-nums",
                      row.key === "restock"
                        ? "text-brand"
                        : row.key === "debt_and_tax"
                          ? "text-amber-500"
                          : row.key === "retained_profit"
                            ? "text-emerald-500"
                            : "text-zinc-900 dark:text-white"
                    )}
                  >
                    {formatINR(structure[row.key])} / mo
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-zinc-200 dark:bg-obsidian-700 overflow-hidden">
                  <div
                    className={classNames("h-full rounded-full", row.color)}
                    style={{ width: `${row.pct}%` }}
                  />
                </div>
                <p
                  className={classNames(
                    "text-[11px] mt-1.5",
                    row.key === "debt_and_tax"
                      ? "text-emerald-500 font-medium"
                      : "text-zinc-500 dark:text-zinc-400"
                  )}
                >
                  {row.key === "debt_and_tax"
                    ? `Refinancing ${formatLakh(finance.inputs.past_debt)} from ${finance.inputs.debt_rate}% to ${finance.refinance.target_rate_pct}% saves ${formatINR(finance.refinance.annual_savings)}/year.`
                    : row.hint}
                </p>
              </div>
            ))}
          </div>
        </div>

        <button
          onClick={() => {
            openCopilot();
            void send(
              `My projected monthly revenue is ${formatINR(finance.present_rev)} with a health score of ${finance.health_score}/100. Suggest how to allocate capital and reduce debt.`
            );
          }}
          className="w-full py-2.5 px-4 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-obsidian-800 dark:hover:bg-obsidian-700 text-zinc-900 dark:text-white border border-zinc-200 dark:border-obsidian-700 text-xs font-semibold transition flex items-center justify-center gap-2"
        >
          <Icon name="sparkles" className="w-3.5 h-3.5 text-brand" />
          Analyze This Structure in AI Copilot
        </button>
      </Card>
    </div>
  );
}

/* -------------------------------------------------------- newbiz sub-tab */
function NewBizPanel({ onExploreSchemes }: { onExploreSchemes: () => void }) {
  const { toast } = useToast();
  const { openCopilot, send } = useCopilot();
  const [presets, setPresets] = useState<Record<string, PricingInputs>>({});
  const [inputs, setInputs] = useState<PricingInputs>(DEFAULT_PRICING);
  const [result, setResult] = useState<PricingResult | null>(null);
  const [computing, setComputing] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await api.get<{ presets: Record<string, PricingInputs> }>(
          "/api/v1/finance/presets"
        );
        if (cancelled) return;
        setPresets(response.presets);
        if (response.presets.apparel) setInputs(response.presets.apparel);
      } catch {
        // Presets are a convenience; defaults still work.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const id = ++requestId.current;
    setComputing(true);
    const handle = window.setTimeout(async () => {
      try {
        const response = await api.post<PricingResult>("/api/v1/finance/pricing", inputs);
        if (id === requestId.current) setResult(response);
      } catch (caught) {
        if (id === requestId.current) {
          toast(caught instanceof Error ? caught.message : "Could not price this plan.", "alert-triangle");
        }
      } finally {
        if (id === requestId.current) setComputing(false);
      }
    }, 300);
    return () => window.clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputs]);

  const update = (key: keyof PricingInputs, value: string | number) => {
    setInputs((current) => ({ ...current, [key]: value }));
  };

  const numberField = (
    key: keyof PricingInputs,
    label: string,
    step = 1,
    accent?: "brand" | "emerald"
  ) => (
    <div>
      <label className="block text-[10px] text-zinc-500 dark:text-zinc-400 mb-1">{label}</label>
      <input
        type="number"
        value={Number(inputs[key])}
        step={step}
        onChange={(event) => update(key, Number(event.target.value))}
        className={classNames(
          "w-full px-2.5 py-2 rounded-xl border text-xs font-mono font-semibold focus:outline-none transition",
          accent === "brand"
            ? "bg-brand/5 border-brand/40 text-brand focus:border-brand"
            : accent === "emerald"
              ? "bg-emerald-500/5 border-emerald-500/35 text-emerald-500 focus:border-emerald-500"
              : "bg-zinc-50 dark:bg-obsidian-800 border-zinc-200 dark:border-obsidian-700 text-zinc-900 dark:text-white focus:border-brand"
        )}
      />
    </div>
  );

  return (
    <div className="space-y-6">
      <Card className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <SectionLabel>New Venture Launchpad</SectionLabel>
          <h2 className="font-display font-bold text-base sm:text-lg text-zinc-900 dark:text-white mt-0.5">
            Unit-Economics &amp; Smart Product Pricing Assessor
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono text-zinc-500 mr-1">Presets:</span>
          {[
            ["apparel", "Boutique", "shirt"],
            ["cafe", "Cafe / QSR", "coffee"],
            ["kirana", "Kirana Mart", "shopping-cart"],
          ].map(([key, label, icon]) => (
            <button
              key={key}
              onClick={() => presets[key] && setInputs(presets[key])}
              className="px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-brand hover:text-white dark:bg-obsidian-800 dark:hover:bg-brand text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-obsidian-700 text-xs font-medium transition flex items-center gap-1.5"
            >
              <Icon name={icon} className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-5 p-6 space-y-5">
          <div className="space-y-3">
            <span className="text-[11px] font-mono uppercase tracking-wider text-brand block">
              1. Startup &amp; Fixed Costs
            </span>
            <div>
              <label className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">
                Business Category
              </label>
              <select
                value={inputs.category}
                onChange={(event) => update("category", event.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700 text-xs font-medium text-zinc-900 dark:text-white focus:outline-none focus:border-brand"
              >
                {[
                  "Retail Apparel & Ethnic Boutique",
                  "Cafe, Bakery & QSR Food Joint",
                  "Hyper-Local Kirana & Supermarket",
                  "Electronics & Mobile Accessories",
                  "Salon, Grooming & Wellness Studio",
                  "Custom D2C / Manufacturing Unit",
                ].map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {numberField("investment", "Investment (₹)", 10000)}
              {numberField("rent", "Shop Rent (₹)", 1000)}
              {numberField("overheads", "Utilities (₹)", 500)}
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-200 dark:border-obsidian-700 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-brand">
                2. Team Payroll
              </span>
              <span className="text-[11px] font-mono font-semibold text-zinc-900 dark:text-white">
                {formatINR(result?.total_wages ?? inputs.workers * inputs.wage_per_worker)} / mo
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {numberField("workers", "Workers Count")}
              {numberField("wage_per_worker", "Avg Wage / Worker (₹)", 500)}
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-200 dark:border-obsidian-700 space-y-3">
            <span className="text-[11px] font-mono uppercase tracking-wider text-brand block">
              3. Product &amp; Profit Goal
            </span>
            <div className="grid grid-cols-3 gap-2.5">
              {numberField("unit_cost", "Unit Cost (₹)", 10, "brand")}
              {numberField("monthly_units", "Monthly Units", 10)}
              {numberField("target_profit", "Target Profit (₹)", 2500, "emerald")}
            </div>
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span className="font-mono">~{result?.daily_units ?? 0} units / day</span>
              <span>
                Fixed Overheads:{" "}
                <strong className="font-mono text-zinc-900 dark:text-white">
                  {formatINR(result?.total_fixed ?? 0)}/mo
                </strong>
              </span>
            </div>
          </div>

          <Button
            onClick={() => {
              if (!result) return;
              openCopilot();
              void send(
                `I am launching a ${inputs.category} with ${formatINR(inputs.investment)} investment. Break-even price is ₹${result.break_even_price}, optimal price ₹${result.optimal_price}, payback ${result.payback_months ?? "∞"} months. Advise on pricing and finance.`
              );
            }}
            className="w-full py-2.5"
          >
            <Icon name="bot" className="w-4 h-4" />
            Send Pricing Blueprint to AI Copilot
          </Button>
        </Card>

        <div className="lg:col-span-7 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-5 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  1. Break-Even Floor
                </span>
                <h4 className="font-display font-bold text-2xl text-zinc-900 dark:text-white font-mono mt-2 tabular-nums">
                  {formatINR(result?.break_even_price)}
                </h4>
                <p className="text-[11px] text-zinc-500 mt-1">Zero-profit survival minimum</p>
              </div>
              <div className="mt-4 pt-3 border-t border-zinc-200 dark:border-obsidian-700 text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Product</span>
                  <span className="font-mono">{formatINR(result?.unit_cost)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Fixed/Unit</span>
                  <span className="font-mono text-amber-500">
                    +{formatINR(result?.fixed_per_unit)}
                  </span>
                </div>
              </div>
            </Card>

            <Card className="p-5 border-brand shadow-brand-sm relative flex flex-col justify-between">
              <span className="absolute -top-2.5 right-4 px-2 py-0.5 rounded bg-brand text-white text-[10px] font-mono font-semibold uppercase">
                AI Optimal
              </span>
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-brand">
                  2. Optimal Profit Price
                </span>
                <h4 className="font-display font-extrabold text-3xl text-brand font-mono mt-2 tabular-nums">
                  {formatINR(result?.optimal_price)}
                </h4>
                <p className="text-[11px] font-mono text-emerald-500 mt-1">
                  +{formatINR(result?.profit_per_unit)} net profit / unit
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-zinc-200 dark:border-obsidian-700 text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Gross Margin</span>
                  <span className="font-mono text-emerald-500 font-semibold">
                    {result?.gross_margin_pct ?? 0}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Markup</span>
                  <span className="font-mono">+{result?.markup_pct ?? 0}%</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span className="text-zinc-500">Monthly Rev</span>
                  <span className="font-mono text-zinc-900 dark:text-white">
                    {formatINR(result?.monthly_revenue)}
                  </span>
                </div>
              </div>
            </Card>

            <Card className="p-5 flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-amber-500">
                  3. Festival Tag MRP
                </span>
                <h4 className="font-display font-bold text-2xl text-zinc-900 dark:text-white font-mono mt-2 tabular-nums">
                  {formatINR(result?.festival_mrp)}
                </h4>
                <p className="text-[11px] text-zinc-500 mt-1">Supports 15% promo discount</p>
              </div>
              <div className="mt-4 pt-3 border-t border-zinc-200 dark:border-obsidian-700 text-[11px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Promo</span>
                  <span className="font-mono text-amber-500">15% Off</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Checkout</span>
                  <span className="font-mono">{formatINR(result?.optimal_price)}</span>
                </div>
              </div>
            </Card>
          </div>

          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-display font-bold text-sm text-zinc-900 dark:text-white">
                  Per-Unit Price Anatomy (
                  <span className="font-mono text-brand">{formatINR(result?.optimal_price)}</span>)
                </h4>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Exact breakdown of every rupee earned per unit
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-obsidian-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-obsidian-700 font-mono text-[11px]">
                Break-Even: {result?.break_even_units ?? 0} units/mo
              </span>
            </div>

            <div className="w-full h-3.5 rounded-full overflow-hidden flex bg-zinc-200 dark:bg-obsidian-800">
              {result &&
                (
                  [
                    ["cost", "bg-brand"],
                    ["wages", "bg-amber-500"],
                    ["rent", "bg-zinc-400"],
                    ["overheads", "bg-zinc-600"],
                    ["profit", "bg-emerald-500"],
                  ] as const
                ).map(([key, color]) => (
                  <div
                    key={key}
                    className={classNames("h-full", color)}
                    style={{ width: `${result.waterfall[key].pct}%` }}
                    title={`${key}: ${result.waterfall[key].pct}%`}
                  />
                ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
              {result &&
                (
                  [
                    ["cost", "Product", "bg-brand"],
                    ["wages", "Wages", "bg-amber-500"],
                    ["rent", "Rent", "bg-zinc-400"],
                    ["overheads", "Overheads", "bg-zinc-600"],
                    ["profit", "Profit", "bg-emerald-500"],
                  ] as const
                ).map(([key, label, dot]) => (
                  <div
                    key={key}
                    className={classNames(
                      "p-2.5 rounded-xl border",
                      key === "profit"
                        ? "bg-emerald-500/10 border-emerald-500/20 col-span-2 sm:col-span-1"
                        : "bg-zinc-50 dark:bg-obsidian-800/70 border-zinc-200 dark:border-obsidian-700"
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-[10px] text-zinc-500">
                      <span className={classNames("w-2 h-2 rounded-full", dot)} /> {label}
                    </span>
                    <p
                      className={classNames(
                        "font-mono font-semibold mt-0.5",
                        key === "profit"
                          ? "font-bold text-emerald-500"
                          : "text-zinc-900 dark:text-white"
                      )}
                    >
                      {formatINR(result.waterfall[key].value)} ({result.waterfall[key].pct}%)
                    </p>
                  </div>
                ))}
            </div>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <Card className="md:col-span-5 p-5 space-y-4">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Capital Payback
                </span>
                <div className="flex items-baseline justify-between mt-1 gap-2">
                  <span className="font-display font-extrabold text-2xl font-mono text-zinc-900 dark:text-white">
                    {result?.payback_months ?? "∞"} Mos
                  </span>
                  <span className="text-[11px] font-mono text-emerald-500 font-semibold">
                    {result?.annual_roi_pct ?? 0}% ROI
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Recovery of <span className="font-mono">{formatINR(inputs.investment)}</span>
                </p>
              </div>
              <div className="pt-3 border-t border-zinc-200 dark:border-obsidian-700 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Stock (40%)</span>
                  <span className="font-mono">{formatINR(result?.capital_split.stock)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Setup (35%)</span>
                  <span className="font-mono">{formatINR(result?.capital_split.setup)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Runway (25%)</span>
                  <span className="font-mono text-emerald-500">
                    {formatINR(result?.capital_split.runway)}
                  </span>
                </div>
              </div>
            </Card>

            <Card className="md:col-span-7 p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3 gap-2">
                  <h4 className="font-display font-bold text-sm text-zinc-900 dark:text-white">
                    AI Pricing Advice
                  </h4>
                  <div className="flex items-center gap-2">
                    {computing && <Spinner className="w-3 h-3 text-brand" />}
                    <Badge tone={result?.viability === "HIGH MARKUP" ? "emerald" : "brand"}>
                      {result?.viability ?? "CALCULATING"}
                    </Badge>
                  </div>
                </div>
                <div className="space-y-2 text-xs">
                  {(result?.advice ?? []).map((tip) => (
                    <div key={tip.title}>
                      <p className="font-semibold text-zinc-900 dark:text-white">{tip.title}</p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                        {tip.body}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              <button
                onClick={onExploreSchemes}
                className="mt-3 pt-3 border-t border-zinc-200 dark:border-obsidian-700 text-xs font-semibold text-brand hover:underline text-left"
              >
                Explore PMEGP 35% Startup Subsidy →
              </button>
            </Card>
          </div>
        </div>
      </div>

      {result && (
        <p className="text-[11px] text-zinc-400 dark:text-zinc-500 px-1">{result.disclaimer}</p>
      )}
    </div>
  );
}

/* -------------------------------------------------------- schemes sub-tab */
function SchemesPanel() {
  const { schemes, overview, refreshAll } = useData();
  const { toast } = useToast();
  const [filter, setFilter] = useState<"all" | "working-capital" | "subsidy">("all");
  const [dossier, setDossier] = useState<SchemeDossier | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const visible = useMemo(
    () => schemes.filter((scheme) => filter === "all" || scheme.category === filter),
    [schemes, filter]
  );

  const openDossier = async (scheme: Scheme) => {
    setOpenId(scheme.id);
    try {
      setDossier(await api.get<SchemeDossier>(`/api/v1/schemes/${scheme.id}/dossier`));
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not load the dossier.", "alert-triangle");
    } finally {
      setOpenId(null);
    }
  };

  const downloadPacket = async (scheme: Scheme) => {
    setDownloading(scheme.id);
    try {
      await api.download(`/api/v1/schemes/${scheme.id}/packet?format=pdf`);
      toast(`Downloaded ${scheme.title} packet (PDF)`, "download");
      await refreshAll();
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not generate the packet.", "alert-triangle");
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-5">
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <SectionLabel>AI-Matched Subsidies &amp; Credit</SectionLabel>
          <h2 className="font-display font-bold text-base sm:text-lg text-zinc-900 dark:text-white mt-0.5">
            Government &amp; MSME Scheme Recommendations
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Pre-filtered for GST-registered Retail MSMEs at{" "}
            <span className="font-mono text-zinc-700 dark:text-zinc-300">
              {formatINR(overview?.forecast.projected_revenue ?? 0)}/mo
            </span>{" "}
            projected turnover
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["all", `All Matched (${schemes.length})`],
              ["working-capital", "Working Capital"],
              ["subsidy", "Capital Subsidy"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setFilter(value)}
              className={classNames(
                "px-3.5 py-1.5 rounded-lg text-xs transition border",
                filter === value
                  ? "font-semibold bg-brand text-white border-brand"
                  : "font-medium bg-zinc-100 dark:bg-obsidian-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-obsidian-700 hover:border-brand/40"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {visible.map((scheme) => (
          <Card key={scheme.id} className="p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    {scheme.category === "working-capital" ? "Working Capital" : "Capital Subsidy"}
                  </span>
                  <h4 className="font-display font-bold text-sm text-zinc-900 dark:text-white mt-0.5">
                    {scheme.title}
                  </h4>
                </div>
                <Badge tone="brand">{scheme.badge}</Badge>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                {scheme.desc}
              </p>
              <div className="grid grid-cols-3 gap-2 mt-4 text-[11px]">
                <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-obsidian-800/60 border border-zinc-200 dark:border-obsidian-700">
                  <span className="text-zinc-500 block text-[10px]">Limit</span>
                  <span className="font-mono font-semibold text-zinc-900 dark:text-white">
                    {scheme.limit}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-obsidian-800/60 border border-zinc-200 dark:border-obsidian-700">
                  <span className="text-zinc-500 block text-[10px]">Interest</span>
                  <span className="font-mono font-semibold text-zinc-900 dark:text-white">
                    {scheme.interest}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-emerald-500/5 border border-emerald-500/20">
                  <span className="text-emerald-600 dark:text-emerald-400 block text-[10px]">
                    Benefit
                  </span>
                  <span className="font-mono font-semibold text-emerald-500">{scheme.subsidy}</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                onClick={() => void openDossier(scheme)}
                loading={openId === scheme.id}
                className="flex-1"
              >
                <Icon name="file-check-2" className="w-3.5 h-3.5 text-brand" /> Eligibility Dossier
              </Button>
              <Button
                onClick={() => void downloadPacket(scheme)}
                loading={downloading === scheme.id}
                className="flex-1"
              >
                <Icon name="download" className="w-3.5 h-3.5" /> Bank Packet
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <p className="text-[11px] text-zinc-400 dark:text-zinc-500 px-1">
        Scheme figures are indicative and compiled from public MSME programme guidelines. Re-verify
        limits and rates with the lending bank before submitting an application.
      </p>

      <Modal open={dossier !== null} onClose={() => setDossier(null)} width="max-w-2xl">
        {dossier && (
          <div className="space-y-4">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-brand">
                Eligibility Dossier
              </p>
              <h3 className="font-display font-bold text-lg text-zinc-900 dark:text-white mt-0.5">
                {dossier.scheme.title}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                {dossier.merchant.name} • {dossier.merchant.city}, {dossier.merchant.state} •{" "}
                {dossier.merchant.gst_verified ? "GST Verified" : "GST Pending"}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                ["Match", `${dossier.scheme.match_score}%`],
                ["Health", `${dossier.health_score}/100`],
                ["Annual Run-Rate", formatLakh(dossier.annualized_run_rate)],
                ["Today's Sales", formatINR(dossier.today.daily_sales)],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="p-3 rounded-xl bg-zinc-50 dark:bg-obsidian-800/70 border border-zinc-200 dark:border-obsidian-700"
                >
                  <span className="text-[10px] uppercase tracking-wider text-zinc-500 block">
                    {label}
                  </span>
                  <span className="font-mono font-semibold text-xs text-zinc-900 dark:text-white">
                    {value}
                  </span>
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-xs">
              <p className="font-semibold text-zinc-900 dark:text-white">
                Refinance opportunity: {formatINR(dossier.refinance.annual_savings)}/yr
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Shifting eligible debt to a {dossier.refinance.target_rate_pct}% scheme rate saves{" "}
                {formatINR(dossier.refinance.monthly_savings)} every month based on current inputs.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-obsidian-800/70 border border-zinc-200 dark:border-obsidian-700">
                <span className="text-zinc-500 block text-[10px] uppercase">Sanction Limit</span>
                <span className="font-mono font-semibold">{dossier.scheme.limit}</span>
              </div>
              <div className="p-3 rounded-xl bg-zinc-50 dark:bg-obsidian-800/70 border border-zinc-200 dark:border-obsidian-700">
                <span className="text-zinc-500 block text-[10px] uppercase">Indicative Rate</span>
                <span className="font-mono font-semibold">{dossier.scheme.interest}</span>
              </div>
            </div>

            <p className="text-[11px] text-zinc-400 dark:text-zinc-500">{dossier.disclaimer}</p>

            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void downloadPacket(dossier.scheme)} className="flex-1">
                <Icon name="download" className="w-3.5 h-3.5" /> Download PDF Packet
              </Button>
              <Button variant="secondary" onClick={() => setDossier(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
