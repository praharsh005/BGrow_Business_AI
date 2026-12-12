import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { Icon, Logo } from "../components/Icon";
import { Button, Input, Label } from "../components/ui";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-zinc-50 dark:bg-obsidian-950">
      <div className="hidden lg:flex flex-col justify-between p-12 bg-obsidian-950 text-white relative overflow-hidden">
        <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-brand/20 blur-3xl" />
        <div className="absolute -bottom-40 -left-24 w-96 h-96 rounded-full bg-brand/10 blur-3xl" />
        <div className="relative">
          <Logo />
        </div>
        <div className="relative space-y-6 max-w-md">
          <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-brand">
            SIH26091 • Hyper-Local Advisory
          </p>
          <h1 className="font-display font-extrabold text-4xl leading-tight">
            Run your store on <span className="text-brand">live numbers</span>, not gut feel.
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            BGrow fuses POS billing, inventory velocity, customer loyalty and MSME finance into
            one deterministic advisory engine — with an AI copilot that never invents a figure.
          </p>
          <div className="grid grid-cols-3 gap-3 pt-4">
            {[
              ["5", "Workspaces"],
              ["4", "MSME schemes"],
              ["6", "Export formats"],
            ].map(([value, label]) => (
              <div
                key={label}
                className="rounded-xl border border-obsidian-700 bg-obsidian-900/70 p-3"
              >
                <p className="font-display font-bold text-xl text-brand">{value}</p>
                <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mt-0.5">
                  {label}
                </p>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-[11px] text-zinc-500">
          Advisory Notice: projections are algorithmic estimates, not guaranteed financial advice.
        </p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8">
            <Logo />
          </div>
          <div className="mb-7">
            <p className="text-[11px] font-mono uppercase tracking-wider text-brand">BGrow Access</p>
            <h2 className="font-display font-bold text-2xl text-zinc-900 dark:text-white mt-1">
              {title}
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">{subtitle}</p>
          </div>
          {children}
          <div className="mt-6 text-center text-xs text-zinc-500 dark:text-zinc-400">{footer}</div>
        </div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("demo@bgrow.in");
  const [password, setPassword] = useState("demo1234");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) {
    const next = (location.state as { from?: string } | null)?.from || "/overview";
    return <Navigate to={next} replace />;
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      navigate("/overview", { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your live merchant workspace."
      footer={
        <>
          New here?{" "}
          <Link to="/register" className="font-semibold text-brand hover:underline">
            Create a store account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label>Email address</Label>
          <div className="relative">
            <Icon
              name="mail"
              className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            />
            <Input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@store.in"
              className="pl-9"
              autoComplete="email"
            />
          </div>
        </div>
        <div>
          <Label>Password</Label>
          <div className="relative">
            <Icon
              name="lock"
              className="w-3.5 h-3.5 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            />
            <Input
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              className="pl-9 pr-10"
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              <Icon name={showPassword ? "eye-off" : "eye"} className="w-4 h-4" />
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-500">
            {error}
          </div>
        )}

        <Button type="submit" loading={busy} className="w-full py-3">
          Sign in to BGrow
        </Button>

        <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-obsidian-900 border border-zinc-200 dark:border-obsidian-700 text-[11px] text-zinc-500 dark:text-zinc-400">
          <p className="font-mono uppercase tracking-wider text-[10px] text-zinc-400 mb-1">
            Demo seed account
          </p>
          <p>
            <span className="font-mono text-zinc-700 dark:text-zinc-300">demo@bgrow.in</span> /{" "}
            <span className="font-mono text-zinc-700 dark:text-zinc-300">demo1234</span> — opens
            RoopSangam Lifestyle with full history.
          </p>
        </div>
      </form>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    store_name: "",
    city: "Hyderabad",
    state: "Telangana",
    area_type: "tier-1" as "tier-1" | "tier-2" | "tier-3",
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/overview" replace />;

  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await register(form);
      navigate("/overview", { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Create your store"
      subtitle="You get a fully seeded demo catalogue on day one — edit anything later."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-brand hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label>Your name</Label>
            <Input required value={form.name} onChange={update("name")} placeholder="Arjun Reddy" />
          </div>
          <div>
            <Label>Store name</Label>
            <Input
              required
              value={form.store_name}
              onChange={update("store_name")}
              placeholder="Reddy Fashion House"
            />
          </div>
        </div>
        <div>
          <Label>Email address</Label>
          <Input
            type="email"
            required
            value={form.email}
            onChange={update("email")}
            placeholder="you@store.in"
            autoComplete="email"
          />
        </div>
        <div>
          <Label>Password (min 6 characters)</Label>
          <Input
            type="password"
            required
            minLength={6}
            value={form.password}
            onChange={update("password")}
            placeholder="Create a password"
            autoComplete="new-password"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>City</Label>
            <Input required value={form.city} onChange={update("city")} />
          </div>
          <div>
            <Label>State</Label>
            <Input required value={form.state} onChange={update("state")} />
          </div>
        </div>
        <div>
          <Label>Market tier</Label>
          <select
            value={form.area_type}
            onChange={update("area_type")}
            className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-obsidian-800 border border-zinc-200 dark:border-obsidian-700 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-brand"
          >
            <option value="tier-1">Tier-1 metro</option>
            <option value="tier-2">Tier-2 city</option>
            <option value="tier-3">Tier-3 town</option>
          </select>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-500">
            {error}
          </div>
        )}

        <Button type="submit" loading={busy} className="w-full py-3">
          Create account &amp; open dashboard
        </Button>
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
          Your store is seeded with a demo catalogue so every screen has live context immediately.
          You can replace the demo data with your own POS imports at any time.
        </p>
      </form>
    </AuthShell>
  );
}
