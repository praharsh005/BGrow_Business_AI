import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Icon, Spinner } from "../components/Icon";
import { Badge, Button, Card, Input, Label, SectionLabel } from "../components/ui";
import { useData } from "../context/DataContext";
import { useToast } from "../context/ToastContext";
import { api } from "../lib/api";
import { classNames, formatINR } from "../lib/format";
import type { Sale } from "../lib/types";

const PAYMENT_MODES = [
  { value: "UPI / QR", label: "UPI / PhonePe / GPay" },
  { value: "Card", label: "Credit / Debit Card" },
  { value: "Cash", label: "Cash Counter" },
];

export function PosPage() {
  const {
    inventory,
    customers,
    connectors,
    recordSale,
    syncPos,
    importFile,
    refreshAll,
  } = useData();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [subTab, setSubTab] = useState<"billing" | "connectors">("billing");
  const [ledger, setLedger] = useState<Sale[]>([]);
  const [ledgerLoading, setLedgerLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [importNote, setImportNote] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [productId, setProductId] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [rating, setRating] = useState(5);
  const [payment, setPayment] = useState(PAYMENT_MODES[0].value);

  const nameRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadLedger = async () => {
    try {
      setLedger(await api.get<Sale[]>("/api/v1/pos/ledger"));
    } catch {
      setLedger([]);
    } finally {
      setLedgerLoading(false);
    }
  };

  useEffect(() => {
    void loadLedger();
  }, []);

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setSubTab("billing");
      window.setTimeout(() => nameRef.current?.focus(), 120);
    }
  }, [searchParams]);

  useEffect(() => {
    if (productId === null && inventory.length > 0) {
      setProductId(inventory[0].id);
    }
  }, [inventory, productId]);

  const product = inventory.find((item) => item.id === productId) || null;
  const total = product ? product.price * qty : 0;
  const profit = product ? (product.price - product.cost) * qty : 0;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!product) return;
    setBusy(true);
    try {
      const sale = await recordSale({
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        product_id: product.id,
        qty,
        rating,
        payment_mode: payment,
      });
      toast(
        `Recorded ${sale.qty}x ${sale.item_name} (${formatINR(sale.amount)}) for ${sale.customer_name}`,
        "check-circle-2"
      );
      setCustomerName("");
      setCustomerPhone("");
      setQty(1);
      await Promise.all([refreshAll(), loadLedger()]);
      nameRef.current?.focus();
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Could not record the sale.", "alert-triangle");
    } finally {
      setBusy(false);
    }
  };

  const pullBills = async () => {
    setSyncing(true);
    try {
      const sale = await syncPos();
      toast(`Synced ${sale.source}: ${sale.customer_name} (${formatINR(sale.amount)})`, "refresh-cw");
      await Promise.all([refreshAll(), loadLedger()]);
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : "Sync failed.", "alert-triangle");
    } finally {
      setSyncing(false);
    }
  };

  const onFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    setImportNote(null);
    try {
      const result = await importFile(file);
      const summary = `${result.imported} of ${result.total_rows} rows imported${
        result.skipped ? `, ${result.skipped} skipped` : ""
      }.`;
      setImportNote(
        result.errors.length
          ? `${summary} ${result.errors.slice(0, 3).join(" ")}`
          : summary
      );
      toast(`Imported ${result.imported} bill(s) from ${result.filename}`, "cloud-download");
      await Promise.all([refreshAll(), loadLedger()]);
    } catch (caught) {
      const detail = caught instanceof Error ? caught.message : "Import failed.";
      setImportNote(detail);
      toast(detail, "alert-triangle");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex p-1 rounded-xl bg-zinc-200/70 dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700">
          {(
            [
              ["billing", "Billing Counter"],
              ["connectors", "App Connectors"],
            ] as const
          ).map(([value, label]) => (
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
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="px-3.5 py-2 rounded-xl bg-brand/10 hover:bg-brand hover:text-white text-brand border border-brand/25 text-xs font-semibold flex items-center gap-2 transition disabled:opacity-60"
          >
            {uploading ? <Spinner className="w-3.5 h-3.5" /> : <Icon name="upload" className="w-3.5 h-3.5" />}
            <span>Import CSV / XLSX / PDF</span>
          </button>
          <button
            onClick={() => void pullBills()}
            disabled={syncing}
            className="px-3.5 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-obsidian-900 dark:hover:bg-obsidian-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-obsidian-700 text-xs font-semibold flex items-center gap-2 transition disabled:opacity-60"
          >
            {syncing ? (
              <Spinner className="w-3.5 h-3.5 text-brand" />
            ) : (
              <Icon name="refresh-cw" className="w-3.5 h-3.5 text-brand" />
            )}
            <span>Pull Vyapar / Tally Bills</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.txt,.json,.xlsx,.xlsm,.pdf"
            onChange={onFile}
            className="hidden"
          />
        </div>
      </div>

      {importNote && (
        <div className="p-3.5 rounded-xl bg-zinc-100 dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 text-xs text-zinc-600 dark:text-zinc-300">
          <span className="font-mono uppercase tracking-wider text-[10px] text-zinc-400 mr-2">
            Import log
          </span>
          {importNote}
        </div>
      )}

      {subTab === "billing" ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-5 p-6">
            <div className="mb-5">
              <h3 className="font-display font-bold text-base text-zinc-900 dark:text-white">
                Direct POS Billing
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Deducts inventory, updates CRM, and recalibrates the forecast
              </p>
            </div>

            <form onSubmit={submit} className="space-y-4">
              <div>
                <Label>Customer Full Name *</Label>
                <Input
                  ref={nameRef}
                  required
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="e.g., Arjun Reddy"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label>Mobile Number *</Label>
                  <Input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    placeholder="+91 98480 12345"
                    className="font-mono"
                  />
                </div>
                <div>
                  <Label>Payment Mode</Label>
                  <select
                    value={payment}
                    onChange={(event) => setPayment(event.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-brand transition"
                  >
                    {PAYMENT_MODES.map((mode) => (
                      <option key={mode.value} value={mode.value}>
                        {mode.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <Label className="mb-0">Item Purchased *</Label>
                  <button
                    type="button"
                    onClick={() => navigate("/inventory?new=1")}
                    className="text-[10px] font-semibold text-brand hover:underline flex items-center gap-1"
                  >
                    <Icon name="plus" className="w-3 h-3" />
                    New product
                  </button>
                </div>
                <select
                  value={productId ?? ""}
                  onChange={(event) => setProductId(Number(event.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-brand transition"
                >
                  {inventory.length === 0 && <option value="">No stock available</option>}
                  {inventory.map((item) => (
                    <option key={item.id} value={item.id} disabled={item.stock <= 0}>
                      {item.name} — {formatINR(item.price)} ({item.stock} left)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Quantity</Label>
                  <Input
                    type="number"
                    min={1}
                    max={50}
                    value={qty}
                    onChange={(event) => setQty(Math.max(1, Number(event.target.value) || 1))}
                    className="font-mono"
                  />
                </div>
                <div>
                  <Label>Rating</Label>
                  <select
                    value={rating}
                    onChange={(event) => setRating(Number(event.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-brand transition"
                  >
                    <option value={5}>★★★★★ (5/5)</option>
                    <option value={4}>★★★★☆ (4/5)</option>
                    <option value={3}>★★★☆☆ (3/5)</option>
                  </select>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-zinc-50 dark:bg-obsidian-800/80 border border-zinc-200 dark:border-obsidian-700 space-y-1.5">
                <div className="flex justify-between items-baseline text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">Total Bill (incl. GST)</span>
                  <span className="font-mono font-bold text-lg text-zinc-900 dark:text-white tabular-nums">
                    {formatINR(total)}
                  </span>
                </div>
                <div className="flex justify-between items-baseline text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">Estimated Bill Profit</span>
                  <span className="font-mono font-semibold text-emerald-500 tabular-nums">
                    +{formatINR(profit)}
                  </span>
                </div>
                {product && (
                  <p className="text-[10px] font-mono text-zinc-400 pt-1 border-t border-zinc-200 dark:border-obsidian-700">
                    {product.stock} units left • {product.sku}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                loading={busy}
                disabled={!product || product.stock <= 0}
                className="w-full py-3 text-sm"
              >
                <Icon name="check-circle-2" className="w-4 h-4" />
                Complete Sale &amp; Update Telemetry
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-7 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display font-bold text-base text-zinc-900 dark:text-white">
                  Today's Sales Ledger
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Auto-synced with inventory, CRM &amp; 30-day forecast
                </p>
              </div>
              <Badge tone="zinc">{ledger.length} bills</Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-obsidian-700 text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                    <th className="py-3 px-2">Customer</th>
                    <th className="py-3 px-2">Item</th>
                    <th className="py-3 px-2 text-right">Amount</th>
                    <th className="py-3 px-2 text-right">Profit</th>
                    <th className="py-3 px-2 text-center">Rating</th>
                    <th className="py-3 px-2 text-right">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/70 dark:divide-obsidian-800 text-xs">
                  {ledgerLoading && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-zinc-500">
                        <Spinner className="w-4 h-4 mx-auto" />
                      </td>
                    </tr>
                  )}
                  {!ledgerLoading &&
                    ledger.map((sale) => (
                      <tr
                        key={sale.id}
                        className="hover:bg-zinc-50 dark:hover:bg-obsidian-800/50 transition"
                      >
                        <td className="py-3 px-2">
                          <p className="font-semibold text-zinc-900 dark:text-white">
                            {sale.customer_name}
                          </p>
                          <p className="text-[10px] font-mono text-zinc-500">{sale.customer_phone}</p>
                        </td>
                        <td className="py-3 px-2 text-zinc-600 dark:text-zinc-300">
                          {sale.qty}x {sale.item_name}
                        </td>
                        <td className="py-3 px-2 text-right font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">
                          {formatINR(sale.amount)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-emerald-500 tabular-nums">
                          +{formatINR(sale.profit)}
                        </td>
                        <td className="py-3 px-2 text-center text-brand font-mono text-[11px]">
                          {"★".repeat(sale.rating)}
                        </td>
                        <td className="py-3 px-2 text-right">
                          <Badge tone="zinc" className="text-[10px]">
                            {sale.source}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  {!ledgerLoading && ledger.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-zinc-500">
                        No bills recorded yet today.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-[10px] font-mono text-zinc-400">
              Real ingestion supports CSV / XLSX / JSON / TXT / PDF exports from Vyapar or Tally —
              demo sync is simulated.
            </p>
          </Card>
        </div>
      ) : (
        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <SectionLabel>Zero-Friction Ingestion</SectionLabel>
                <h3 className="font-display font-bold text-lg text-zinc-900 dark:text-white mt-0.5">
                  External Business App Connectors
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Pull live invoices, buyer phone numbers, and SKU counts from your existing billing
                  apps
                </p>
              </div>
              <Button onClick={() => void pullBills()} loading={syncing} className="px-4 py-2.5">
                <Icon name="cloud-download" className="w-4 h-4" />
                Pull Latest Bills Now
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {connectors.map((connector) => (
                <div
                  key={connector.name}
                  className="p-4 rounded-xl bg-zinc-50 dark:bg-obsidian-800/70 border border-zinc-200 dark:border-obsidian-700 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-sm text-zinc-900 dark:text-white">
                      {connector.name}
                    </span>
                    <Badge tone={connector.mode === "Webhook" ? "brand" : "emerald"}>
                      {connector.mode}
                    </Badge>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">{connector.description}</p>
                  <div className="pt-2 border-t border-zinc-200 dark:border-obsidian-700 flex items-center justify-between text-[11px] font-mono text-zinc-400">
                    <span>Status: {connector.status}</span>
                    <Icon
                      name={connector.mode === "Webhook" ? "radio" : "check-circle"}
                      className={classNames(
                        "w-4 h-4",
                        connector.mode === "Webhook" ? "text-brand" : "text-emerald-500"
                      )}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 p-4 rounded-xl border border-dashed border-zinc-300 dark:border-obsidian-600 bg-zinc-50/60 dark:bg-obsidian-950/40">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-zinc-900 dark:text-white">
                    Real bill import (no paid API needed)
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Export bills from Vyapar / Tally and upload the CSV, XLSX, JSON or PDF. Columns
                    needed: customer, phone, item, qty, amount.
                  </p>
                </div>
                <Button variant="secondary" onClick={() => fileRef.current?.click()} loading={uploading}>
                  <Icon name="upload" className="w-3.5 h-3.5 text-brand" />
                  Upload bill file
                </Button>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display font-bold text-base text-zinc-900 dark:text-white">
                  Connected Customers
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {customers.length} loyalty profiles auto-matched from POS &amp; imports
                </p>
              </div>
              <Badge tone="brand">CRM synced</Badge>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {customers.slice(0, 6).map((customer) => (
                <div
                  key={customer.id}
                  className="p-3.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800/60 border border-zinc-200 dark:border-obsidian-700"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                      {customer.name}
                    </p>
                    <Badge tone={customer.tier.includes("Platinum") ? "brand" : "zinc"}>
                      {customer.visits}x
                    </Badge>
                  </div>
                  <p className="text-[10px] font-mono text-zinc-500 mt-1">{customer.phone}</p>
                  <p className="text-[10px] text-zinc-400 mt-1 truncate">{customer.tier}</p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
