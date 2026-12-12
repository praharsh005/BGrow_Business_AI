import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import { Badge, Button, Card, EmptyState, PageLoader, SectionLabel } from "../components/ui";
import { useData } from "../context/DataContext";
import { useToast } from "../context/ToastContext";
import { classNames, formatINR } from "../lib/format";

export function InventoryPage() {
  const {
    inventory,
    loading,
    refreshInventory,
    refreshAll,
    applyDiscount,
    applyAllDiscounts,
  } = useData();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [filter, setFilter] = useState<"all" | "clearance">("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [applyingAll, setApplyingAll] = useState(false);

  useEffect(() => {
    if (searchParams.get("filter") === "clearance") setFilter("clearance");
  }, [searchParams]);

  const flagged = inventory.filter((item) => item.discount_pct > 0 && !item.discount_applied);
  const slowCount = inventory.filter((item) => item.days_unsold >= 35).length;

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (filter === "clearance" && item.discount_pct <= 0 && !item.discount_applied) return false;
      if (!needle) return true;
      return (
        item.name.toLowerCase().includes(needle) ||
        item.sku.toLowerCase().includes(needle) ||
        item.category.toLowerCase().includes(needle)
      );
    });
  }, [inventory, filter, search]);

  const onApply = async (productId: number) => {
    setBusyId(productId);
    try {
      const updated = await applyDiscount(productId);
      toast(`${updated.name}: ${updated.discount_pct}% festival discount activated`, "zap");
      await refreshAll();
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not apply the discount.", "alert-triangle");
    } finally {
      setBusyId(null);
    }
  };

  const onApplyAll = async () => {
    setApplyingAll(true);
    try {
      const result = await applyAllDiscounts();
      toast(result.message, "zap");
      await Promise.all([refreshInventory(), refreshAll()]);
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not activate discounts.", "alert-triangle");
    } finally {
      setApplyingAll(false);
    }
  };

  if (loading && inventory.length === 0) return <PageLoader label="Reading live stock matrix…" />;

  return (
    <div className="space-y-6">
      <Card className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand/15 text-brand border border-brand/25 flex items-center justify-center shrink-0 mt-0.5">
            <Icon name="flame" className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-bold text-base text-zinc-900 dark:text-white">
                Festival Stock Liquidation Engine
              </h2>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-500 border border-amber-500/20">
                {slowCount} SKUs Flagged
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Apply precision AI festive discounts on stagnant SKUs to unlock trapped working
              capital and raise daily sales velocity.
            </p>
          </div>
        </div>
        <Button
          onClick={() => void onApplyAll()}
          loading={applyingAll}
          disabled={flagged.length === 0}
          className="shrink-0 px-4 py-2.5"
        >
          <Icon name="zap" className="w-3.5 h-3.5" />
          {flagged.length > 0
            ? `Apply All AI Discounts (${flagged.length})`
            : "All Discounts Active"}
        </Button>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-zinc-200/70 dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700">
          {(
            [
              ["all", "All Stock"],
              ["clearance", "Festival Clearance"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setFilter(value)}
              className={classNames(
                "px-4 py-1.5 rounded-lg text-xs transition",
                filter === value
                  ? "font-semibold bg-white dark:bg-obsidian-800 text-zinc-900 dark:text-white shadow-sm"
                  : "font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Icon
            name="search"
            className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2"
          />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search SKU, product or category…"
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 text-xs text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-brand transition"
          />
        </div>
      </div>

      {flagged.length > 0 && (
        <div>
          <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-3 flex items-center gap-2">
            <Icon name="flame" className="w-3.5 h-3.5 text-brand" />
            <span>AI-Recommended Festival Discounts</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {flagged.map((product) => {
              const locked = product.cost * product.stock;
              return (
                <Card
                  key={product.id}
                  className="p-5 border-brand/30 hover:border-brand/50 transition flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="min-w-0">
                        <p className="font-mono text-[10px] text-zinc-400">{product.sku}</p>
                        <h4 className="font-display font-bold text-sm text-zinc-900 dark:text-white truncate">
                          {product.name}
                        </h4>
                      </div>
                      <Badge tone="brand">{product.discount_pct}% OFF</Badge>
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {product.days_unsold} days unsold • {product.stock} units • unlocks{" "}
                      <span className="font-mono text-zinc-700 dark:text-zinc-300">
                        {formatINR(locked)}
                      </span>
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2 rounded-lg bg-zinc-50 dark:bg-obsidian-800/60 border border-zinc-200 dark:border-obsidian-700">
                        <span className="text-zinc-500 block">Current Tag</span>
                        <span className="font-mono font-semibold text-zinc-900 dark:text-white">
                          {formatINR(product.price)}
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-emerald-500/5 border border-emerald-500/20">
                        <span className="text-emerald-600 dark:text-emerald-400 block">After Promo</span>
                        <span className="font-mono font-semibold text-emerald-500">
                          {formatINR(product.price * (1 - product.discount_pct / 100))}
                        </span>
                      </div>
                    </div>
                  </div>
                  <Button
                    onClick={() => void onApply(product.id)}
                    loading={busyId === product.id}
                    className="mt-4 w-full"
                  >
                    <Icon name="tag" className="w-3.5 h-3.5" />
                    Activate {product.discount_pct}% Discount
                  </Button>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <SectionLabel>Inventory</SectionLabel>
            <h3 className="font-display font-bold text-base text-zinc-900 dark:text-white mt-0.5">
              Live Stock &amp; Velocity Matrix
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Real-time deductions synced from POS billing
            </p>
          </div>
          <Badge tone="zinc">{visible.length} SKUs shown</Badge>
        </div>

        {visible.length === 0 ? (
          <EmptyState
            title="No SKUs match this view"
            hint="Clear the search or switch back to All Stock."
            className="border-0 bg-transparent dark:bg-transparent"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-obsidian-700 text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                  <th className="py-3 px-3">SKU &amp; Product</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3 text-right">Stock</th>
                  <th className="py-3 px-3 text-right">Cost</th>
                  <th className="py-3 px-3 text-right">Price</th>
                  <th className="py-3 px-3 text-right">Unsold</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/70 dark:divide-obsidian-800 text-xs">
                {visible.map((product) => {
                  const slow = product.days_unsold >= 35;
                  return (
                    <tr
                      key={product.id}
                      className="hover:bg-zinc-50 dark:hover:bg-obsidian-800/50 transition"
                    >
                      <td className="py-3 px-3">
                        <p className="font-semibold text-zinc-900 dark:text-white">{product.name}</p>
                        <p className="text-[10px] font-mono text-zinc-400">{product.sku}</p>
                      </td>
                      <td className="py-3 px-3 text-zinc-600 dark:text-zinc-300">
                        {product.category}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-900 dark:text-white">
                        {product.stock}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-500">
                        {formatINR(product.cost)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-zinc-900 dark:text-white">
                        {formatINR(product.price)}
                      </td>
                      <td
                        className={classNames(
                          "py-3 px-3 text-right font-mono tabular-nums",
                          slow ? "text-amber-500" : "text-zinc-500"
                        )}
                      >
                        {product.days_unsold}d
                      </td>
                      <td className="py-3 px-3">
                        <Badge
                          tone={
                            product.discount_applied
                              ? "brand"
                              : slow
                                ? "amber"
                                : "emerald"
                          }
                        >
                          {product.discount_applied ? "Promo Active" : product.velocity}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right">
                        {product.discount_pct > 0 && !product.discount_applied ? (
                          <button
                            onClick={() => void onApply(product.id)}
                            disabled={busyId === product.id}
                            className="px-2.5 py-1 rounded-lg bg-brand/10 hover:bg-brand hover:text-white text-brand border border-brand/25 text-[11px] font-semibold transition disabled:opacity-60"
                          >
                            {product.discount_pct}% Off
                          </button>
                        ) : (
                          <span className="text-[11px] text-zinc-400 font-mono">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
