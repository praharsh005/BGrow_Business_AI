import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon, Spinner } from "../components/Icon";
import { Badge, Button, Card, PageLoader, SectionLabel } from "../components/ui";
import { useData } from "../context/DataContext";
import { useToast } from "../context/ToastContext";
import { api } from "../lib/api";
import { classNames, formatINR } from "../lib/format";
import type { Sentiment } from "../lib/types";

const TIERS = [
  { value: "all", label: "All Tiers" },
  { value: "Platinum VIP", label: "Platinum VIP" },
  { value: "Gold Member", label: "Gold Member" },
  { value: "Regular", label: "Regular / New" },
];

function Stars({ rating, className = "" }: { rating: number; className?: string }) {
  return (
    <span className={classNames("text-brand font-mono tracking-tight", className)}>
      {"★".repeat(Math.max(0, Math.min(5, Math.round(rating))))}
      <span className="text-zinc-300 dark:text-obsidian-600">
        {"★".repeat(Math.max(0, 5 - Math.round(rating)))}
      </span>
    </span>
  );
}

export function CustomersPage() {
  const { customers, loading, sendOffer, refreshCustomers } = useData();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState("all");
  const [sentiment, setSentiment] = useState<Sentiment | null>(null);
  const [sentimentLoading, setSentimentLoading] = useState(true);
  const [offeringId, setOfferingId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await api.get<Sentiment>("/api/v1/customers/sentiment");
        if (!cancelled) setSentiment(result);
      } catch {
        if (!cancelled) setSentiment(null);
      } finally {
        if (!cancelled) setSentimentLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return customers.filter((customer) => {
      if (
        tier !== "all" &&
        !(
          customer.tier === tier ||
          (tier === "Regular" &&
            !customer.tier.includes("Platinum") &&
            !customer.tier.includes("Gold"))
        )
      ) {
        return false;
      }
      if (!needle) return true;
      return (
        customer.name.toLowerCase().includes(needle) ||
        customer.phone.toLowerCase().includes(needle) ||
        customer.last_item.toLowerCase().includes(needle)
      );
    });
  }, [customers, search, tier]);

  const onOffer = async (customerId: number) => {
    setOfferingId(customerId);
    try {
      const result = await sendOffer(customerId);
      toast(result.message, "message-circle-heart");
      await refreshCustomers();
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not send the offer.", "alert-triangle");
    } finally {
      setOfferingId(null);
    }
  };

  if (loading && customers.length === 0) return <PageLoader label="Building loyalty profile…" />;

  const average = sentiment?.rating ?? 0;
  const reviewCount = sentiment?.total_reviews ?? 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <Card className="lg:col-span-4 p-6 space-y-5">
        <div>
          <SectionLabel>Verified Sentiment</SectionLabel>
          <h3 className="font-display font-bold text-base text-zinc-900 dark:text-white mt-0.5">
            Store Rating Score
          </h3>
        </div>

        <div className="p-5 rounded-xl bg-zinc-900 dark:bg-obsidian-950 border border-brand/30 text-center">
          <p className="font-display font-extrabold text-4xl font-mono text-white">
            {average.toFixed(1)} <span className="text-brand">★</span>
          </p>
          <p className="text-xs text-zinc-400 mt-1">
            <span className="font-mono text-white">{reviewCount}</span> POS-verified ratings
          </p>
          <div className="mt-3.5 flex flex-wrap justify-center gap-1.5">
            {[
              ["Fabric", 96],
              ["Festive", 94],
              ["Pricing", 91],
            ].map(([label, value]) => (
              <span
                key={label}
                className="text-[10px] font-mono px-2 py-0.5 rounded bg-obsidian-800 text-zinc-300 border border-obsidian-700"
              >
                {label} {value}%
              </span>
            ))}
          </div>
        </div>

        <div>
          <h4 className="text-[11px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-3">
            Recent Feedback
          </h4>
          {sentimentLoading ? (
            <div className="py-8 text-center">
              <Spinner className="w-4 h-4 mx-auto text-brand" />
            </div>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {(sentiment?.reviews ?? []).map((review, index) => (
                <div
                  key={`${review.customer}-${index}`}
                  className="p-3 rounded-xl bg-zinc-50 dark:bg-obsidian-800/60 border border-zinc-200 dark:border-obsidian-700"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                      {review.customer}
                    </p>
                    <Stars rating={review.rating} className="text-[11px]" />
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                    {review.item}
                  </p>
                  <p className="text-[10px] font-mono text-zinc-400 mt-1">{review.source}</p>
                </div>
              ))}
              {(sentiment?.reviews ?? []).length === 0 && (
                <p className="text-xs text-zinc-500 py-4 text-center">
                  No POS-verified feedback yet.
                </p>
              )}
            </div>
          )}
        </div>
      </Card>

      <Card className="lg:col-span-8 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <SectionLabel>Repeat Buyer Intelligence</SectionLabel>
            <h3 className="font-display font-bold text-base text-zinc-900 dark:text-white mt-0.5">
              Frequent Customers Directory
            </h3>
          </div>
          <Button onClick={() => navigate("/pos?new=1")} className="px-3.5 py-2">
            <Icon name="plus" className="w-3.5 h-3.5" /> Record Visit
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Icon
              name="search"
              className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search customer name, phone, or item…"
              className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700 text-xs text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-brand transition"
            />
          </div>
          <select
            value={tier}
            onChange={(event) => setTier(event.target.value)}
            className="px-3 py-2 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700 text-xs text-zinc-700 dark:text-zinc-200 focus:outline-none focus:border-brand"
          >
            {TIERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-obsidian-700 text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3 text-right">Visits</th>
                <th className="py-3 px-3">Last Purchased</th>
                <th className="py-3 px-3 text-right">Total Spend</th>
                <th className="py-3 px-3">Tier</th>
                <th className="py-3 px-3 text-right">VIP Offer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200/70 dark:divide-obsidian-800 text-xs">
              {visible.map((customer) => (
                <tr
                  key={customer.id}
                  className="hover:bg-zinc-50 dark:hover:bg-obsidian-800/50 transition"
                >
                  <td className="py-3 px-3">
                    <p className="font-semibold text-zinc-900 dark:text-white">{customer.name}</p>
                    <p className="text-[10px] font-mono text-zinc-500">{customer.phone}</p>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-900 dark:text-white">
                    {customer.visits}x
                  </td>
                  <td className="py-3 px-3 text-zinc-600 dark:text-zinc-300">
                    {customer.last_item}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-zinc-900 dark:text-white">
                    {formatINR(customer.total_spend)}
                  </td>
                  <td className="py-3 px-3">
                    <Badge
                      tone={
                        customer.tier.includes("Platinum")
                          ? "brand"
                          : customer.tier.includes("Gold")
                            ? "amber"
                            : "zinc"
                      }
                    >
                      {customer.tier}
                    </Badge>
                  </td>
                  <td className="py-3 px-3 text-right">
                    <button
                      onClick={() => void onOffer(customer.id)}
                      disabled={offeringId === customer.id}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500 hover:text-white text-emerald-500 border border-emerald-500/20 text-[11px] font-semibold transition disabled:opacity-60"
                    >
                      {offeringId === customer.id ? "Sending…" : "Send 15% Offer"}
                    </button>
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-zinc-500">
                    No customers match this filter yet — record a sale to grow the CRM.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
          Ratings and visit counts update automatically from every POS bill. Offers are simulated
          WhatsApp sends in this build.
        </p>
      </Card>
    </div>
  );
}
