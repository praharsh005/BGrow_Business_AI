import { forwardRef, useEffect } from "react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import { classNames } from "../lib/format";
import { useToast } from "../context/ToastContext";
import { Icon, Spinner } from "./Icon";

/* ------------------------------------------------------------------ cards */
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={classNames(
        "bg-white dark:bg-obsidian-900 rounded-2xl border border-zinc-200 dark:border-obsidian-700",
        className
      )}
    >
      {children}
    </div>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <span className="text-[11px] font-mono uppercase tracking-wider text-brand">
      {children}
    </span>
  );
}

/* ----------------------------------------------------------------- badges */
type Tone = "brand" | "emerald" | "amber" | "zinc" | "red";

const TONES: Record<Tone, string> = {
  brand: "bg-brand/10 text-brand border border-brand/20",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20",
  amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20",
  zinc: "bg-zinc-100 dark:bg-obsidian-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-obsidian-700",
  red: "bg-red-500/10 text-red-500 border border-red-500/20",
};

export function Badge({
  children,
  tone = "zinc",
  className = "",
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={classNames(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-mono font-medium",
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

/* ---------------------------------------------------------------- buttons */
type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand hover:bg-brand-hover text-white",
  secondary:
    "bg-zinc-100 hover:bg-zinc-200 dark:bg-obsidian-800 dark:hover:bg-obsidian-700 text-zinc-800 dark:text-zinc-100 border border-zinc-200 dark:border-obsidian-700",
  ghost:
    "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-obsidian-800",
  danger: "bg-red-500/10 text-red-500 border border-red-500/20 hover:bg-red-500/20",
};

export function Button({
  children,
  variant = "primary",
  className = "",
  loading = false,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  loading?: boolean;
}) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={classNames(
        "inline-flex items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60",
        VARIANTS[variant],
        className
      )}
    >
      {loading && <Spinner className="w-3.5 h-3.5" />}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ forms */
export const inputClass =
  "w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700 text-sm text-zinc-900 dark:text-white placeholder-zinc-400 dark:placeholder-zinc-500 focus:outline-none focus:border-brand transition";

export const numberInputClass =
  "w-full px-3 py-2 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700 text-xs font-mono text-zinc-900 dark:text-white focus:outline-none focus:border-brand transition";

export function Label({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <label
      className={classNames(
        "block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5",
        className
      )}
    >
      {children}
    </label>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className = "", ...rest }, ref) {
    return <input ref={ref} {...rest} className={classNames(inputClass, className)} />;
  }
);

export function Select({
  className = "",
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={classNames(inputClass, className)}>
      {children}
    </select>
  );
}

/* ------------------------------------------------------------------ modal */
export function Modal({
  open,
  onClose,
  children,
  width = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={classNames(
          "bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 rounded-2xl w-full p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto",
          width
        )}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-obsidian-800 transition"
        >
          <Icon name="x" className="w-4 h-4" />
        </button>
        {children}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- toasts */
export function ToastStack() {
  const { toasts, dismiss } = useToast();
  return (
    <div className="fixed top-5 right-5 z-[70] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((item) => (
        <div
          key={item.id}
          className="pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl bg-zinc-900 dark:bg-obsidian-800 text-white text-xs font-medium shadow-xl border border-zinc-700 dark:border-brand/40 animate-[toast-in_180ms_ease-out]"
          role="status"
        >
          <Icon name={item.icon} className="w-4 h-4 text-brand shrink-0" />
          <span className="leading-snug flex-1">{item.message}</span>
          <button
            onClick={() => dismiss(item.id)}
            aria-label="Dismiss"
            className="text-zinc-500 hover:text-white transition"
          >
            <Icon name="x" className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ empty/loading */
export function EmptyState({
  title,
  hint,
  className = "",
}: {
  title: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div
      className={classNames(
        "p-8 text-center rounded-2xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700",
        className
      )}
    >
      <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">{title}</p>
      {hint && <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">{hint}</p>}
    </div>
  );
}

export function PageLoader({ label = "Syncing live telemetry…" }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-zinc-500 dark:text-zinc-400">
      <Spinner className="w-6 h-6 text-brand" />
      <p className="text-xs font-mono">{label}</p>
    </div>
  );
}
