import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useCopilot } from "../context/CopilotContext";
import { useData } from "../context/DataContext";
import { useTheme } from "../context/ThemeContext";
import { classNames } from "../lib/format";
import { CopilotDrawer } from "./CopilotDrawer";
import { Icon, Logo } from "./Icon";
import { Modal, ToastStack } from "./ui";

const NAV = [
  { to: "/overview", label: "Overview", icon: "layout-dashboard" },
  { to: "/pos", label: "POS & Sales", icon: "shopping-bag" },
  { to: "/inventory", label: "Inventory", icon: "package-check" },
  { to: "/finance", label: "Finance & Growth", icon: "brain-circuit" },
  { to: "/customers", label: "Customers", icon: "users-round" },
];

const TITLES: Record<string, string> = {
  "/overview": "Overview",
  "/pos": "POS & Sales",
  "/inventory": "Inventory",
  "/finance": "Finance & Growth",
  "/customers": "Customers",
};

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout, deleteAccount } = useAuth();
  const { overview, inventory } = useData();
  const { isDark, toggleTheme } = useTheme();
  const { toggleCopilot, closeCopilot } = useCopilot();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const store = overview?.store || user?.store;
  const title = TITLES[location.pathname] || "BGrow";
  const restockCount = inventory.filter((item) => item.stock_status !== "healthy").length;

  const handleDeleteAccount = async () => {
    if (!deletePassword) {
      setDeleteError("Enter your password to confirm deletion.");
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await deleteAccount(deletePassword);
      setDeleteOpen(false);
      setDeletePassword("");
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not delete the account.");
    } finally {
      setDeleteBusy(false);
    }
  };

  useEffect(() => {
    closeCopilot();
    setMobileOpen(false);
    setMenuOpen(false);
  }, [location.pathname, closeCopilot]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        toggleCopilot();
      } else if (event.key === "Escape") {
        closeCopilot();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [toggleCopilot, closeCopilot]);

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const initials = (user?.name || "B G")
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="flex min-h-screen">
      <div
        onClick={() => setMobileOpen(false)}
        className={classNames(
          "fixed inset-0 z-30 bg-black/60 backdrop-blur-[2px] lg:hidden",
          mobileOpen ? "block" : "hidden"
        )}
      />

      <aside
        className={classNames(
          "fixed inset-y-0 left-0 z-40 w-60 bg-white dark:bg-obsidian-900 border-r border-zinc-200 dark:border-obsidian-700 flex flex-col justify-between transition-transform duration-200 lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div>
          <div className="h-16 px-5 flex items-center justify-between border-b border-zinc-200 dark:border-obsidian-700">
            <Link to="/overview" aria-label="BGrow home">
              <Logo />
            </Link>
            <button
              onClick={() => setMobileOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-obsidian-800"
              aria-label="Close navigation"
            >
              <Icon name="x" className="w-4 h-4" />
            </button>
          </div>

          <div className="mx-3 mt-4 p-3 rounded-xl bg-zinc-50 dark:bg-obsidian-800/70 border border-zinc-200 dark:border-obsidian-700">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Active Store
              </span>
              <span className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-500">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Live POS
              </span>
            </div>
            <p className="font-display font-bold text-xs text-zinc-900 dark:text-white truncate">
              {store?.name || "Loading store…"}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
              {store ? `${store.city} • ${store.gst_verified ? "GST Verified" : "GST Pending"}` : "—"}
            </p>
          </div>

          <nav className="px-3 py-4 space-y-1">
            {NAV.map((item) => {
              const showBadge = item.to === "/inventory" && restockCount > 0;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    classNames(
                      "w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-all border",
                      isActive
                        ? "font-semibold bg-brand/15 text-brand border-brand/25"
                        : "font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-obsidian-800 border-transparent"
                    )
                  }
                >
                  <span className="flex items-center gap-3">
                    <Icon name={item.icon} className="w-4 h-4" />
                    <span>{item.label}</span>
                  </span>
                  {showBadge && (
                    <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md bg-brand/15 text-brand border border-brand/25">
                      {restockCount}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-zinc-200 dark:border-obsidian-700 space-y-2">
          <button
            onClick={() => toggleCopilot(true)}
            className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-obsidian-800 hover:border-brand/50 border border-zinc-200 dark:border-obsidian-700 flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-300 transition"
          >
            <span className="flex items-center gap-2 font-medium">
              <Icon name="sparkles" className="w-3.5 h-3.5 text-brand" />
              <span>AI Copilot</span>
            </span>
            <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 text-zinc-400">
              Ctrl K
            </kbd>
          </button>
          <div className="px-2 flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
            <span>Footfall Cluster</span>
            <span className="font-mono text-emerald-500 font-medium">+18.4%</span>
          </div>
        </div>
      </aside>

      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/85 dark:bg-obsidian-950/85 backdrop-blur-md border-b border-zinc-200 dark:border-obsidian-700 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-zinc-100 dark:bg-obsidian-900 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-obsidian-700"
              aria-label="Open navigation"
            >
              <Icon name="menu" className="w-4 h-4" />
            </button>
            <h1 className="font-display font-bold text-base sm:text-lg text-zinc-900 dark:text-white truncate">
              {title}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => navigate("/pos?new=1")}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition"
            >
              <Icon name="plus" className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Sale</span>
            </button>

            <button
              onClick={() => toggleCopilot(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-obsidian-900 dark:hover:bg-obsidian-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-obsidian-700 text-xs font-medium transition"
            >
              <Icon name="bot" className="w-3.5 h-3.5 text-brand" />
              <span className="hidden sm:inline">Ask AI</span>
            </button>

            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 dark:bg-obsidian-900 dark:hover:bg-obsidian-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-obsidian-700 transition"
              title="Toggle Dark / Light Theme"
              aria-label="Toggle theme"
            >
              <Icon name={isDark ? "sun" : "moon"} className="w-4 h-4" />
            </button>

            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen((current) => !current)}
                className="w-9 h-9 rounded-xl bg-brand/15 text-brand border border-brand/25 font-mono font-semibold text-xs flex items-center justify-center hover:bg-brand/25 transition"
                aria-label="Account menu"
              >
                {initials}
              </button>
              {menuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 shadow-2xl p-2 z-50">
                  <div className="px-3 py-2 border-b border-zinc-200 dark:border-obsidian-700 mb-1">
                    <p className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                      {user?.name}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {user?.email}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      navigate("/finance?tab=schemes");
                      setMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-obsidian-800 flex items-center gap-2"
                  >
                    <Icon name="landmark" className="w-3.5 h-3.5 text-brand" /> MSME Schemes
                  </button>
                  <button
                    onClick={() => {
                      setDeleteOpen(true);
                      setDeletePassword("");
                      setDeleteError(null);
                      setMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs text-red-500 hover:bg-red-500/10 flex items-center gap-2"
                  >
                    <Icon name="trash-2" className="w-3.5 h-3.5" /> Delete account
                  </button>
                  <button
                    onClick={logout}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs text-red-500 hover:bg-red-500/10 flex items-center gap-2"
                  >
                    <Icon name="log-out" className="w-3.5 h-3.5" /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>

        <footer className="border-t border-zinc-200 dark:border-obsidian-700 px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-zinc-500">
          <span>
            <strong className="text-zinc-900 dark:text-white font-display">
              B<span className="text-brand">Grow</span>
            </strong>{" "}
            — Hyper-Local Business Advisory &amp; Financial Structuring
          </span>
          <span className="font-mono">Forecast Engine v4.1 • Obsidian Edition</span>
        </footer>
      </div>

      <CopilotDrawer />
      <ToastStack />

      <Modal
        open={deleteOpen}
        onClose={() => {
          if (!deleteBusy) setDeleteOpen(false);
        }}
        width="max-w-md"
      >
        <h2 className="font-display font-bold text-lg text-zinc-900 dark:text-white">
          Delete account permanently
        </h2>
        <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
          This erases <strong className="text-zinc-700 dark:text-zinc-200">{user?.email}</strong>,
          the store, inventory, bills, customers, finance inputs and AI transcripts. It cannot be
          undone.
        </p>
        <label className="block mt-4 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wide">
          Confirm with your password
          <input
            type="password"
            value={deletePassword}
            onChange={(event) => setDeletePassword(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void handleDeleteAccount();
            }}
            placeholder="Current password"
            className="mt-1.5 w-full px-3 py-2.5 rounded-xl bg-zinc-100 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700 text-sm font-normal normal-case tracking-normal text-zinc-900 dark:text-white focus:outline-none focus:border-red-500 transition"
            autoFocus
          />
        </label>
        {deleteError && <p className="mt-2 text-xs text-red-500">{deleteError}</p>}
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            onClick={() => setDeleteOpen(false)}
            disabled={deleteBusy}
            className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-obsidian-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-obsidian-700 hover:bg-zinc-200 dark:hover:bg-obsidian-700 disabled:opacity-60 transition"
          >
            Cancel
          </button>
          <button
            onClick={() => void handleDeleteAccount()}
            disabled={deleteBusy}
            className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold disabled:opacity-60 transition"
          >
            {deleteBusy ? "Deleting…" : "Delete everything"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
