import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Label,
  Modal,
  PageLoader,
  SectionLabel,
  inputClass,
} from "../components/ui";
import { useData } from "../context/DataContext";
import { useToast } from "../context/ToastContext";
import { classNames, formatINR } from "../lib/format";
import type { Product, StockMovement } from "../lib/types";

type Filter = "all" | "restock" | "out" | "clearance";

const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "all", label: "All stock" },
  { value: "restock", label: "Needs restock" },
  { value: "out", label: "Out of stock" },
  { value: "clearance", label: "Festival clearance" },
];

const STATUS_META: Record<
  Product["stock_status"],
  { label: string; tone: "red" | "amber" | "emerald" }
> = {
  out: { label: "Out of stock", tone: "red" },
  low: { label: "Low stock", tone: "amber" },
  healthy: { label: "Healthy", tone: "emerald" },
};

function formatDate(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function coverLabel(days: number | null): string {
  if (days === null) return "—";
  return days > 365 ? "365d+" : `${days}d`;
}

/* ------------------------------------------------------------------ create / edit */
function ProductFormModal({
  open,
  product,
  onClose,
  onSaved,
}: {
  open: boolean;
  product: Product | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const { createProduct, updateProduct } = useData();
  const { toast } = useToast();
  const editing = product !== null;

  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [category, setCategory] = useState("General");
  const [stock, setStock] = useState("0");
  const [cost, setCost] = useState("0");
  const [price, setPrice] = useState("0");
  const [reorderLevel, setReorderLevel] = useState("10");
  const [supplier, setSupplier] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(product?.name ?? "");
    setSku(product?.sku ?? "");
    setCategory(product?.category ?? "General");
    setStock("0");
    setCost(product ? String(product.cost) : "0");
    setPrice(product ? String(product.price) : "0");
    setReorderLevel(product ? String(product.reorder_level) : "10");
    setSupplier(product?.supplier ?? "");
    setError(null);
  }, [open, product]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError("Product name is required.");
      return;
    }
    const costValue = Math.max(0, Number(cost) || 0);
    const priceValue = Math.max(0, Number(price) || 0);
    const opening = Math.max(0, Math.floor(Number(stock) || 0));
    const reorder = Math.max(0, Math.floor(Number(reorderLevel) || 0));

    setBusy(true);
    setError(null);
    try {
      if (editing && product) {
        await updateProduct(product.id, {
          name: name.trim(),
          sku: sku.trim() || undefined,
          category: category.trim() || "General",
          cost: costValue,
          price: priceValue,
          reorder_level: reorder,
          supplier: supplier.trim(),
        });
        await onSaved(`${name.trim()} updated.`);
      } else {
        const created = await createProduct({
          name: name.trim(),
          sku: sku.trim() || null,
          category: category.trim() || "General",
          stock: opening,
          cost: costValue,
          price: priceValue,
          reorder_level: reorder,
          supplier: supplier.trim(),
        });
        await onSaved(
          `${created.name} added as ${created.sku}${opening > 0 ? ` with ${opening} opening units` : ""}.`
        );
      }
      onClose();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not save the product.";
      setError(message);
      toast(message, "alert-triangle");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={() => (!busy ? onClose() : undefined)} width="max-w-2xl">
      <h2 className="font-display font-bold text-lg text-zinc-900 dark:text-white">
        {editing ? "Edit product" : "Add new product"}
      </h2>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        {editing
          ? "Stock changes go through Receive stock so every unit stays auditable."
          : "Opening stock is recorded as the first entry in the movement ledger."}
      </p>

      <form onSubmit={submit} className="mt-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <Label>Product name *</Label>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g., Pure Linen Festive Shirt"
              className={inputClass}
              autoFocus
            />
          </div>
          <div>
            <Label>SKU {editing ? "" : "(auto if blank)"}</Label>
            <input
              value={sku}
              onChange={(event) => setSku(event.target.value)}
              placeholder="SKU-107"
              className={classNames(inputClass, "font-mono")}
            />
          </div>
          <div>
            <Label>Category</Label>
            <input
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="Men Shirts"
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <Label>Cost / unit</Label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={cost}
              onChange={(event) => setCost(event.target.value)}
              className={classNames(inputClass, "font-mono")}
            />
          </div>
          <div>
            <Label>Selling price</Label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              className={classNames(inputClass, "font-mono")}
            />
          </div>
          <div>
            <Label>Reorder at</Label>
            <input
              type="number"
              min={0}
              step={1}
              value={reorderLevel}
              onChange={(event) => setReorderLevel(event.target.value)}
              className={classNames(inputClass, "font-mono")}
            />
          </div>
          <div>
            <Label>{editing ? "On hand (locked)" : "Opening stock"}</Label>
            <input
              type="number"
              min={0}
              step={1}
              value={editing ? String(product?.stock ?? 0) : stock}
              onChange={(event) => setStock(event.target.value)}
              disabled={editing}
              className={classNames(inputClass, "font-mono", editing && "opacity-50")}
            />
          </div>
        </div>

        {priceValue(cost, price) && (
          <p className="text-[11px] font-mono text-amber-500">
            Selling price is below cost — every sale will book a loss.
          </p>
        )}

        <div>
          <Label>Supplier</Label>
          <input
            value={supplier}
            onChange={(event) => setSupplier(event.target.value)}
            placeholder="e.g., Linen House, Hyderabad"
            className={inputClass}
          />
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-500">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            <Icon name={editing ? "check" : "package-plus"} className="w-3.5 h-3.5" />
            {editing ? "Save changes" : "Add product"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function priceValue(cost: string, price: string): boolean {
  const c = Number(cost) || 0;
  const p = Number(price) || 0;
  return p > 0 && p < c;
}

/* ------------------------------------------------------------------ restock */
function RestockModal({
  product,
  onClose,
  onSaved,
}: {
  product: Product | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const { receiveStock } = useData();
  const { toast } = useToast();
  const [quantity, setQuantity] = useState("1");
  const [unitCost, setUnitCost] = useState("0");
  const [movementType, setMovementType] = useState<"restock" | "return" | "adjustment">(
    "restock"
  );
  const [supplier, setSupplier] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!product) return;
    setQuantity(String(Math.max(1, product.suggested_reorder || 1)));
    setUnitCost(String(product.cost));
    setMovementType("restock");
    setSupplier(product.supplier);
    setNote("");
    setError(null);
  }, [product]);

  if (!product) return null;

  const delta = Math.floor(Number(quantity) || 0);
  const signed = movementType === "adjustment" ? delta : Math.abs(delta);
  const newStock = product.stock + signed;
  const receiptCost = Math.max(0, Number(unitCost) || 0);
  const projectedCost =
    signed > 0
      ? Math.round(
          ((product.stock * product.cost + signed * receiptCost) /
            Math.max(1, product.stock + signed)) *
            100
        ) / 100
      : product.cost;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (movementType === "adjustment" && signed === 0) {
      setError("Enter a non-zero adjustment (use a negative number to reduce stock).");
      return;
    }
    if (movementType !== "adjustment" && signed <= 0) {
      setError("Quantity must be greater than zero.");
      return;
    }
    if (newStock < 0) {
      setError("Stock cannot go negative.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await receiveStock(product.id, {
        quantity: signed,
        movement_type: movementType,
        unit_cost: signed > 0 ? receiptCost : undefined,
        supplier: supplier.trim(),
        note: note.trim(),
      });
      await onSaved(
        `${product.name}: stock ${newStock >= product.stock ? "+" : ""}${newStock - product.stock} → ${newStock} units.`
      );
      onClose();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not update stock.";
      setError(message);
      toast(message, "alert-triangle");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={() => (!busy ? onClose() : undefined)} width="max-w-lg">
      <h2 className="font-display font-bold text-lg text-zinc-900 dark:text-white">
        Receive stock
      </h2>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        {product.name} · {product.sku}
      </p>

      <div className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400">On hand</p>
          <p className="font-mono font-bold text-zinc-900 dark:text-white">{product.stock}</p>
        </div>
        <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400">Reorder at</p>
          <p className="font-mono font-bold text-zinc-900 dark:text-white">
            {product.reorder_level}
          </p>
        </div>
        <div className="p-2.5 rounded-xl bg-brand/10 border border-brand/20">
          <p className="text-[10px] uppercase tracking-wider text-brand/70">Suggested</p>
          <p className="font-mono font-bold text-brand">{product.suggested_reorder}</p>
        </div>
      </div>

      <form onSubmit={submit} className="mt-4 space-y-3.5">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Movement</Label>
            <select
              value={movementType}
              onChange={(event) =>
                setMovementType(event.target.value as "restock" | "return" | "adjustment")
              }
              className={inputClass}
            >
              <option value="restock">Restock / purchase</option>
              <option value="return">Customer return</option>
              <option value="adjustment">Adjustment (signed)</option>
            </select>
          </div>
          <div>
            <Label>Quantity {movementType === "adjustment" ? "(signed)" : ""}</Label>
            <input
              type="number"
              step={1}
              min={movementType === "adjustment" ? -1_000_000 : 1}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              className={classNames(inputClass, "font-mono")}
              autoFocus
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Unit cost</Label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={unitCost}
              onChange={(event) => setUnitCost(event.target.value)}
              disabled={signed <= 0}
              className={classNames(inputClass, "font-mono", signed <= 0 && "opacity-50")}
            />
          </div>
          <div>
            <Label>Supplier</Label>
            <input
              value={supplier}
              onChange={(event) => setSupplier(event.target.value)}
              placeholder="Supplier name"
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <Label>Note</Label>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="e.g., Festive purchase, damaged units correction…"
            className={inputClass}
          />
        </div>

        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-obsidian-800/70 border border-zinc-200 dark:border-obsidian-700 flex items-center justify-between text-xs">
          <span className="text-zinc-500 dark:text-zinc-400">New stock after posting</span>
          <span
            className={classNames(
              "font-mono font-bold tabular-nums",
              newStock < 0
                ? "text-red-500"
                : newStock <= product.reorder_level
                  ? "text-amber-500"
                  : "text-emerald-500"
            )}
          >
            {newStock} units
          </span>
        </div>
        {signed > 0 && (
          <p className="text-[10px] font-mono text-zinc-400">
            Moving-average cost after receipt: {formatINR(projectedCost)} / unit
          </p>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-500">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy} disabled={newStock < 0}>
            <Icon name="package-plus" className="w-3.5 h-3.5" />
            Post {signed >= 0 ? "+" : ""}
            {signed} units
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* ------------------------------------------------------------------ history */
const MOVEMENT_META: Record<string, { label: string; tone: "brand" | "emerald" | "amber" | "zinc" | "red" }> = {
  opening: { label: "Opening stock", tone: "zinc" },
  restock: { label: "Restock", tone: "emerald" },
  return: { label: "Customer return", tone: "emerald" },
  sale: { label: "Sale", tone: "brand" },
  adjustment: { label: "Adjustment", tone: "amber" },
  archive: { label: "Archived", tone: "red" },
};

function HistoryModal({
  product,
  onClose,
}: {
  product: Product | null;
  onClose: () => void;
}) {
  const { loadStockMovements } = useData();
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!product) return;
    setLoading(true);
    setError(null);
    loadStockMovements(product.id)
      .then(setMovements)
      .catch((caught: unknown) =>
        setError(caught instanceof Error ? caught.message : "Could not load movements.")
      )
      .finally(() => setLoading(false));
  }, [product, loadStockMovements]);

  if (!product) return null;

  const meta = STATUS_META[product.stock_status];

  return (
    <Modal open onClose={onClose} width="max-w-2xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg text-zinc-900 dark:text-white">
            {product.name}
          </h2>
          <p className="mt-0.5 text-xs font-mono text-zinc-400">
            {product.sku} · {product.category}
          </p>
        </div>
        <Badge tone={meta.tone}>{meta.label}</Badge>
      </div>

      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400">On hand</p>
          <p className="font-mono font-bold text-zinc-900 dark:text-white">{product.stock}</p>
        </div>
        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400">Sold (30d)</p>
          <p className="font-mono font-bold text-zinc-900 dark:text-white">
            {product.sold_units_30d}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400">Cover</p>
          <p className="font-mono font-bold text-zinc-900 dark:text-white">
            {coverLabel(product.days_cover)}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400">Stock value</p>
          <p className="font-mono font-bold text-zinc-900 dark:text-white">
            {formatINR(product.stock_value)}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <SectionLabel>Stock movement ledger</SectionLabel>
        <span className="text-[10px] font-mono text-zinc-400">
          {movements.length} entries
        </span>
      </div>

      <div className="mt-2 max-h-72 overflow-y-auto divide-y divide-zinc-200/70 dark:divide-obsidian-800">
        {loading && <p className="py-6 text-center text-xs text-zinc-500">Loading ledger…</p>}
        {!loading && error && <p className="py-6 text-center text-xs text-red-500">{error}</p>}
        {!loading && !error && movements.length === 0 && (
          <p className="py-6 text-center text-xs text-zinc-500">No movements yet.</p>
        )}
        {movements.map((movement) => {
          const movementMeta = MOVEMENT_META[movement.kind] ?? {
            label: movement.kind,
            tone: "zinc" as const,
          };
          return (
            <div key={movement.id} className="py-2.5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Badge tone={movementMeta.tone}>{movementMeta.label}</Badge>
                  <span className="text-[10px] font-mono text-zinc-400">
                    {formatDate(movement.created_at)}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {movement.note || movement.reference || "—"}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p
                  className={classNames(
                    "font-mono font-bold tabular-nums text-xs",
                    movement.qty > 0
                      ? "text-emerald-500"
                      : movement.qty < 0
                        ? "text-zinc-900 dark:text-white"
                        : "text-zinc-400"
                  )}
                >
                  {movement.qty > 0 ? "+" : ""}
                  {movement.qty}
                </p>
                <p className="text-[10px] font-mono text-zinc-400">
                  {formatINR(movement.unit_cost)}/u
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ delete */
function DeleteProductModal({
  product,
  onClose,
  onSaved,
}: {
  product: Product | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const { deleteProduct } = useData();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!product) return null;
  const hasSales = product.sold_units > 0;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await deleteProduct(product.id);
      await onSaved(result.message);
      onClose();
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not delete the product.";
      setError(message);
      toast(message, "alert-triangle");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={() => (!busy ? onClose() : undefined)} width="max-w-md">
      <h2 className="font-display font-bold text-lg text-zinc-900 dark:text-white">
        {hasSales ? "Archive product" : "Delete product"}
      </h2>
      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
        <strong className="text-zinc-700 dark:text-zinc-200">{product.name}</strong>{" "}
        {hasSales ? (
          <>
            has <strong>{product.sold_units}</strong> recorded sales. It will be archived —
            removed from billing and inventory but its sales history stays intact.
          </>
        ) : (
          <>has no sales history and will be permanently deleted.</>
        )}
      </p>
      {error && <p className="mt-3 text-xs text-red-500">{error}</p>}
      <div className="mt-5 flex items-center justify-end gap-2">
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button variant="danger" onClick={() => void submit()} loading={busy}>
          <Icon name={hasSales ? "archive" : "trash-2"} className="w-3.5 h-3.5" />
          {hasSales ? "Archive product" : "Delete permanently"}
        </Button>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ page */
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
  const [searchParams, setSearchParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [applyingAll, setApplyingAll] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [historyTarget, setHistoryTarget] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  useEffect(() => {
    const requested = searchParams.get("filter");
    if (requested === "clearance" || requested === "restock" || requested === "out") {
      setFilter(requested);
    }
    if (searchParams.get("new") === "1") {
      setEditing(null);
      setFormOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const flagged = inventory.filter((item) => item.discount_pct > 0 && !item.discount_applied);
  const slowCount = inventory.filter((item) => item.days_unsold >= 35).length;
  const alertProducts = useMemo(
    () =>
      inventory
        .filter((item) => item.stock_status !== "healthy")
        .sort((a, b) =>
          a.stock_status === b.stock_status ? a.stock - b.stock : a.stock_status === "out" ? -1 : 1
        ),
    [inventory]
  );
  const outCount = alertProducts.filter((item) => item.stock_status === "out").length;
  const lowCount = alertProducts.length - outCount;

  const totals = useMemo(() => {
    return inventory.reduce(
      (acc, item) => {
        acc.units += item.stock;
        acc.value += item.stock_value;
        acc.sold30 += item.sold_units_30d;
        acc.revenue30 += item.revenue_30d;
        acc.restockValue += item.suggested_reorder * item.cost;
        return acc;
      },
      { units: 0, value: 0, sold30: 0, revenue30: 0, restockValue: 0 }
    );
  }, [inventory]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (filter === "clearance" && item.discount_pct <= 0 && !item.discount_applied) return false;
      if (filter === "restock" && item.stock_status === "healthy") return false;
      if (filter === "out" && item.stock_status !== "out") return false;
      if (!needle) return true;
      return (
        item.name.toLowerCase().includes(needle) ||
        item.sku.toLowerCase().includes(needle) ||
        item.category.toLowerCase().includes(needle) ||
        item.supplier.toLowerCase().includes(needle)
      );
    });
  }, [inventory, filter, search]);

  const afterMutation = async (message: string) => {
    toast(message, "check-circle-2");
    await Promise.all([refreshInventory(), refreshAll()]);
  };

  const onApply = async (product: Product) => {
    setBusyId(product.id);
    try {
      const updated = await applyDiscount(product.id);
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
            <Icon name="boxes" className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-bold text-base text-zinc-900 dark:text-white">
                Inventory Control
              </h2>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-brand/10 text-brand border border-brand/20">
                {inventory.length} active SKUs
              </span>
              {alertProducts.length > 0 && (
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-500 border border-amber-500/20">
                  {alertProducts.length} need restock
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Add products, receive purchase stock and track exactly what sold versus what is
              left on the shelf.
            </p>
          </div>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
          className="shrink-0 px-4 py-2.5"
        >
          <Icon name="package-plus" className="w-4 h-4" />
          Add new product
        </Button>
      </Card>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400 font-mono">On hand</p>
          <p className="mt-1 font-display font-bold text-xl text-zinc-900 dark:text-white font-mono tabular-nums">
            {totals.units.toLocaleString("en-IN")} <span className="text-xs text-zinc-400">units</span>
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            across {inventory.length} SKUs
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400 font-mono">Stock value</p>
          <p className="mt-1 font-display font-bold text-xl text-zinc-900 dark:text-white font-mono tabular-nums">
            {formatINR(totals.value)}
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">at landed cost</p>
        </Card>
        <Card className="p-4">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400 font-mono">Sold · 30 days</p>
          <p className="mt-1 font-display font-bold text-xl text-zinc-900 dark:text-white font-mono tabular-nums">
            {totals.sold30} <span className="text-xs text-zinc-400">units</span>
          </p>
          <p className="text-[11px] text-emerald-500 font-mono">{formatINR(totals.revenue30)} revenue</p>
        </Card>
        <Card className="p-4">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400 font-mono">Restock alerts</p>
          <p className="mt-1 font-display font-bold text-xl text-zinc-900 dark:text-white font-mono tabular-nums">
            {alertProducts.length}
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            <span className="text-red-500">{outCount} out</span> ·{" "}
            <span className="text-amber-500">{lowCount} low</span> ·{" "}
            {formatINR(totals.restockValue)} to buy
          </p>
        </Card>
      </section>

      {alertProducts.length > 0 && (
        <Card className="p-5 border-amber-500/30">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Icon name="bell-ring" className="w-4 h-4 text-amber-500" />
              <h3 className="font-display font-bold text-sm text-zinc-900 dark:text-white">
                Restock alerts
              </h3>
              <Badge tone="amber">{alertProducts.length}</Badge>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Suggested quantities cover ~21 days of recent demand.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {alertProducts.slice(0, 6).map((product) => {
              const meta = STATUS_META[product.stock_status];
              return (
                <div
                  key={product.id}
                  className="p-3.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800/70 border border-zinc-200 dark:border-obsidian-700"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                        {product.name}
                      </p>
                      <p className="text-[10px] font-mono text-zinc-400">{product.sku}</p>
                    </div>
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px]">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      {product.stock} left · reorder at {product.reorder_level}
                    </span>
                    <span className="font-mono text-brand">
                      +{product.suggested_reorder} suggested
                    </span>
                  </div>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      onClick={() => setRestockTarget(product)}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-brand text-white text-[11px] font-semibold hover:bg-brand-hover transition flex items-center justify-center gap-1.5"
                    >
                      <Icon name="package-plus" className="w-3 h-3" />
                      Receive stock
                    </button>
                    <button
                      onClick={() => setHistoryTarget(product)}
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:border-brand/40 transition"
                    >
                      <Icon name="history" className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Card className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-brand/20">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand/15 text-brand border border-brand/25 flex items-center justify-center shrink-0 mt-0.5">
            <Icon name="flame" className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display font-bold text-sm text-zinc-900 dark:text-white">
                Festival Stock Liquidation Engine
              </h3>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-500 border border-amber-500/20">
                {slowCount} SKUs flagged
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
              Apply precision AI festive discounts on stagnant SKUs to unlock trapped working
              capital.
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
            ? `Apply all AI discounts (${flagged.length})`
            : "All discounts active"}
        </Button>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-1 rounded-xl bg-zinc-200/70 dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700">
          {FILTERS.map((entry) => (
            <button
              key={entry.value}
              onClick={() => setFilter(entry.value)}
              className={classNames(
                "px-3.5 py-1.5 rounded-lg text-xs transition",
                filter === entry.value
                  ? "font-semibold bg-white dark:bg-obsidian-800 text-zinc-900 dark:text-white shadow-sm"
                  : "font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
              )}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-80">
          <Icon
            name="search"
            className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2"
          />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search SKU, product, category or supplier…"
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 text-xs text-zinc-900 dark:text-white placeholder-zinc-400 focus:outline-none focus:border-brand transition"
          />
        </div>
      </div>

      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <SectionLabel>Stock register</SectionLabel>
            <h3 className="font-display font-bold text-base text-zinc-900 dark:text-white mt-0.5">
              Live stock &amp; sales velocity
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Sold counts come from POS bills and imported invoices; stock is decremented atomically.
            </p>
          </div>
          <Badge tone="zinc">{visible.length} SKUs shown</Badge>
        </div>

        {visible.length === 0 ? (
          <EmptyState
            title="No SKUs match this view"
            hint="Clear the search, switch to All stock, or add your first product."
            className="border-0 bg-transparent dark:bg-transparent"
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-obsidian-700 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  <th className="py-3 px-3">SKU &amp; product</th>
                  <th className="py-3 px-3">Category</th>
                  <th className="py-3 px-3 text-right">Sold 30d</th>
                  <th className="py-3 px-3 text-right">Left</th>
                  <th className="py-3 px-3 text-right">Cover</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200/70 dark:divide-obsidian-800 text-xs">
                {visible.map((product) => {
                  const meta = STATUS_META[product.stock_status];
                  const slow = product.days_unsold >= 35;
                  return (
                    <tr
                      key={product.id}
                      className="hover:bg-zinc-50 dark:hover:bg-obsidian-800/50 transition"
                    >
                      <td className="py-3 px-3">
                        <p className="font-semibold text-zinc-900 dark:text-white">{product.name}</p>
                        <p className="text-[10px] font-mono text-zinc-400">
                          {product.sku}
                          {product.supplier ? ` · ${product.supplier}` : ""}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-zinc-600 dark:text-zinc-300">
                        {product.category}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-900 dark:text-white">
                        {product.sold_units_30d}
                        <span className="block text-[10px] text-zinc-400">
                          {product.sold_units} all-time
                        </span>
                      </td>
                      <td
                        className={classNames(
                          "py-3 px-3 text-right font-mono font-bold tabular-nums",
                          product.stock_status === "out"
                            ? "text-red-500"
                            : product.stock_status === "low"
                              ? "text-amber-500"
                              : "text-zinc-900 dark:text-white"
                        )}
                      >
                        {product.stock}
                        <span className="block text-[10px] font-normal text-zinc-400">
                          reorder at {product.reorder_level} · {formatINR(product.stock_value)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-zinc-500">
                        {coverLabel(product.days_cover)}
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        <p
                          className={classNames(
                            "mt-1 text-[10px] font-mono truncate",
                            slow ? "text-amber-500" : "text-zinc-400"
                          )}
                        >
                          {product.discount_applied ? "Promo active" : product.velocity}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {product.discount_pct > 0 && !product.discount_applied && (
                            <button
                              onClick={() => void onApply(product)}
                              disabled={busyId === product.id}
                              className="px-2 py-1 rounded-lg bg-brand/10 hover:bg-brand hover:text-white text-brand border border-brand/25 text-[10px] font-semibold transition disabled:opacity-60"
                              title={`Apply ${product.discount_pct}% discount`}
                            >
                              {product.discount_pct}%
                            </button>
                          )}
                          <button
                            onClick={() => setRestockTarget(product)}
                            className="px-2 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500 hover:text-white text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 text-[10px] font-semibold transition flex items-center gap-1"
                            title="Receive stock"
                          >
                            <Icon name="package-plus" className="w-3 h-3" />
                            Restock
                          </button>
                          <button
                            onClick={() => setHistoryTarget(product)}
                            className="p-1.5 rounded-lg bg-zinc-100 dark:bg-obsidian-800 text-zinc-500 hover:text-brand border border-zinc-200 dark:border-obsidian-700 transition"
                            title="Movement history"
                          >
                            <Icon name="history" className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => {
                              setEditing(product);
                              setFormOpen(true);
                            }}
                            className="p-1.5 rounded-lg bg-zinc-100 dark:bg-obsidian-800 text-zinc-500 hover:text-brand border border-zinc-200 dark:border-obsidian-700 transition"
                            title="Edit product"
                          >
                            <Icon name="pencil" className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(product)}
                            className="p-1.5 rounded-lg bg-zinc-100 dark:bg-obsidian-800 text-zinc-500 hover:text-red-500 border border-zinc-200 dark:border-obsidian-700 transition"
                            title="Delete or archive"
                          >
                            <Icon name="trash-2" className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ProductFormModal
        open={formOpen}
        product={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={afterMutation}
      />
      <RestockModal
        product={restockTarget}
        onClose={() => setRestockTarget(null)}
        onSaved={afterMutation}
      />
      <HistoryModal product={historyTarget} onClose={() => setHistoryTarget(null)} />
      <DeleteProductModal
        product={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onSaved={afterMutation}
      />
    </div>
  );
}
