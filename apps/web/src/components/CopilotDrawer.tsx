import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCopilot } from "../context/CopilotContext";
import { useData } from "../context/DataContext";
import { useTheme } from "../context/ThemeContext";
import { classNames, formatCompactINR, formatINR } from "../lib/format";
import { Markdown } from "../lib/markdown";
import { Icon, Spinner } from "./Icon";

const QUICK_PROMPTS = [
  "How is my monthly mileage projection and profit looking?",
  "Which dead stock needs a festival discount right now?",
  "Advise me on pricing products for my new business based on rent, wages and product cost",
  "Suggest a financial plan to save loan interest",
  "Who are my top frequent buyers today?",
  "Check my MUDRA & CGTMSE scheme eligibility",
];

export function CopilotDrawer() {
  const {
    open,
    expanded,
    messages,
    sending,
    closeCopilot,
    toggleExpanded,
    send,
    clear,
    exportChat,
  } = useCopilot();
  const { overview, customers, finance } = useData();
  const { isDark } = useTheme();
  const navigate = useNavigate();
  const [input, setInput] = useState("");
  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending, open]);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 220);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = input.trim();
    if (!value) return;
    setInput("");
    void send(value);
  };

  const runAction = (route: string) => {
    closeCopilot();
    navigate(route);
  };

  const kpis = overview?.kpis;
  const topCustomer = customers[0];

  return (
    <>
      <div
        onClick={closeCopilot}
        className={classNames(
          "fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] transition-opacity",
          open ? "block" : "hidden"
        )}
      />
      <aside
        className={classNames(
          "fixed top-0 right-0 z-[55] h-full w-full bg-white dark:bg-obsidian-900 border-l border-zinc-200 dark:border-obsidian-700 shadow-2xl transition-transform duration-300 flex flex-col",
          expanded ? "sm:w-[92vw] sm:max-w-5xl" : "sm:w-[440px]",
          open ? "translate-x-0" : "translate-x-full"
        )}
        aria-hidden={!open}
      >
        <div className="h-16 px-5 border-b border-zinc-200 dark:border-obsidian-700 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand/15 text-brand flex items-center justify-center border border-brand/25">
              <Icon name="bot" className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display font-bold text-sm text-zinc-900 dark:text-white">
                  BGrow AI Copilot
                </h2>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-500">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Synced
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Live POS, Stock &amp; Finance Intelligence
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={toggleExpanded}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-obsidian-800 transition"
              title="Expand / Collapse Workspace"
            >
              <Icon name={expanded ? "minimize-2" : "maximize-2"} className="w-4 h-4" />
            </button>
            <button
              onClick={() => void exportChat("txt")}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-obsidian-800 transition"
              title="Export Transcript"
            >
              <Icon name="download" className="w-4 h-4" />
            </button>
            <button
              onClick={() => void clear()}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-obsidian-800 transition"
              title="Reset Chat"
            >
              <Icon name="rotate-ccw" className="w-4 h-4" />
            </button>
            <button
              onClick={closeCopilot}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-obsidian-800 transition"
              title="Close (Esc)"
            >
              <Icon name="x" className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 flex min-h-0 overflow-hidden">
          <div className="flex-1 flex flex-col min-w-0">
            <div
              ref={threadRef}
              className="flex-1 p-5 overflow-y-auto space-y-4 bg-zinc-50/50 dark:bg-obsidian-950/60"
            >
              {messages.length === 0 && (
                <div className="text-center text-xs text-zinc-500 dark:text-zinc-400 pt-8">
                  <Icon name="sparkles" className="w-6 h-6 text-brand mx-auto mb-2" />
                  Ask about sales, margins, pricing, loans, or buyers.
                </div>
              )}
              {messages.map((message, index) =>
                message.role === "user" ? (
                  <div key={message.id ?? `u-${index}`} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm px-3.5 py-2.5 bg-brand text-white">
                      <p className="text-xs leading-relaxed whitespace-pre-wrap">{message.content}</p>
                      <div className="mt-1 text-[10px] text-white/75 text-right font-mono">
                        {message.created_at || ""}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div key={message.id ?? `a-${index}`} className="flex items-start gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-brand/15 text-brand border border-brand/25 flex items-center justify-center shrink-0 mt-0.5">
                      <Icon name="bot" className="w-3.5 h-3.5" />
                    </div>
                    <div className="max-w-[88%] rounded-2xl rounded-tl-sm px-3.5 py-3 bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 text-zinc-700 dark:text-zinc-200">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[10px] font-mono uppercase text-brand font-semibold">
                          BGrow AI
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">
                          {message.created_at || ""}
                        </span>
                      </div>
                      <Markdown text={message.content} />
                      {message.actions.length > 0 && (
                        <div className="mt-2.5 pt-2 border-t border-zinc-200 dark:border-obsidian-700 flex flex-wrap gap-1.5">
                          {message.actions.map((action) => (
                            <button
                              key={action.label}
                              onClick={() => runAction(action.route)}
                              className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-brand hover:text-white dark:bg-obsidian-800 dark:hover:bg-brand text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-obsidian-700 font-semibold text-[11px] transition"
                            >
                              {action.label} →
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              )}
            </div>

            {sending && (
              <div className="px-5 py-2 border-t border-zinc-200 dark:border-obsidian-700 bg-zinc-50 dark:bg-obsidian-900 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand animate-bounce" />
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-brand animate-bounce"
                    style={{ animationDelay: "0.15s" }}
                  />
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-brand animate-bounce"
                    style={{ animationDelay: "0.3s" }}
                  />
                </span>
                <span>Analyzing live telemetry…</span>
              </div>
            )}

            <div className="px-4 py-2.5 border-t border-zinc-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    onClick={() => void send(prompt)}
                    disabled={sending}
                    className="shrink-0 px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-obsidian-800 hover:bg-brand/15 hover:text-brand dark:hover:text-brand text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-obsidian-700 text-[11px] font-medium transition disabled:opacity-50"
                  >
                    {prompt.length > 34 ? prompt.slice(0, 32) + "…" : prompt}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={submit}
              className="p-4 border-t border-zinc-200 dark:border-obsidian-700 bg-white dark:bg-obsidian-900 flex items-center gap-2 shrink-0"
            >
              <input
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Ask about sales, margins, pricing, loans, or buyers…"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700 text-xs sm:text-sm text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-brand transition"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-white font-semibold text-xs transition flex items-center gap-1.5 shrink-0 disabled:opacity-60"
              >
                {sending ? <Spinner className="w-3.5 h-3.5" /> : <span>Send</span>}
                <Icon name="arrow-up" className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>

          {expanded && (
            <div className="hidden sm:block w-80 border-l border-zinc-200 dark:border-obsidian-700 bg-zinc-50 dark:bg-obsidian-950 p-5 overflow-y-auto space-y-5 shrink-0">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Live Context Injected
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                    LIVE
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="p-3 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 flex justify-between">
                    <span className="text-zinc-500 dark:text-zinc-400">Daily Speed</span>
                    <span className="font-mono font-semibold text-zinc-900 dark:text-white tabular-nums">
                      {formatINR(kpis?.daily_sales)}/day
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 flex justify-between">
                    <span className="text-zinc-500 dark:text-zinc-400">30-Day Est.</span>
                    <span className="font-mono font-semibold text-brand tabular-nums">
                      {formatCompactINR(overview?.forecast.projected_revenue)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 flex justify-between">
                    <span className="text-zinc-500 dark:text-zinc-400">Slow Stock</span>
                    <span className="font-mono font-semibold text-amber-500">
                      {(kpis?.slow_count ?? 0) > 0 ? `${kpis?.slow_count} SKUs` : "Optimized"}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 flex justify-between gap-2">
                    <span className="text-zinc-500 dark:text-zinc-400">Top Buyer</span>
                    <span className="font-mono font-semibold text-zinc-900 dark:text-white truncate">
                      {topCustomer ? `${topCustomer.name.split(" ")[0]} (${topCustomer.visits}x)` : "—"}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block mb-3">
                  Pinned Prescriptions
                </span>
                <div className="space-y-2.5 text-xs">
                  <div className="p-3.5 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 space-y-1">
                    <span className="text-[10px] font-mono text-brand uppercase">
                      Festive Clearance
                    </span>
                    <p className="font-semibold text-zinc-900 dark:text-white">
                      15–25% Off Stagnant Ethnic SKUs
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Unlocks {formatCompactINR(overview?.deadstock.locked_capital)} trapped capital
                      before the festive peak.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 space-y-1">
                    <span className="text-[10px] font-mono text-emerald-500 uppercase">
                      Interest Refinance
                    </span>
                    <p className="font-semibold text-zinc-900 dark:text-white">
                      Move {formatCompactINR(finance?.inputs.past_debt)} Debt to MUDRA Tarun
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Drops rate from {finance?.inputs.debt_rate ?? 0}% to 9.2%, saving{" "}
                      {formatINR(finance?.refinance.annual_savings)}/yr.
                    </p>
                  </div>
                </div>
              </div>

              <div className="text-[10px] font-mono text-zinc-400 flex items-center gap-1.5">
                <span
                  className={classNames(
                    "w-1.5 h-1.5 rounded-full",
                    isDark ? "bg-brand" : "bg-brand"
                  )}
                />
                Theme: {isDark ? "Obsidian" : "Light"}
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
