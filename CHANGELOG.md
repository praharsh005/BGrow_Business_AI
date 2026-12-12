# Changelog

All notable changes to SIH26091 / BGrow are documented here. Dates use IST (UTC+05:30).

## [1.0.0] — 2026-12-12

### Added

- **Backend (`apps/api`)**
  - FastAPI app with async SQLAlchemy, JWT auth (bcrypt hashing), sliding-window rate limits,
    request-id logging and a global exception handler.
  - Models for users, stores, products, customers, sales, daily metrics, finance inputs,
    chat messages and generated documents; automatic `create_all` + demo seeding on startup.
  - Deterministic advisory engine: telemetry, trajectory, health score, capital structure,
    refinance savings, three-tier new-venture pricing, scheme matching, discount suggestions,
    customer tiering and stock turnover — with edge-case tests.
  - Services for overview payloads, atomic POS sales, universal bill ingestion (CSV/XLSX/JSON/
    TXT/PDF), PDF/DOCX/XLSX/CSV/JSON/TXT exports and a Gemini → Groq → rules copilot.
  - Routers for auth, overview, POS, inventory, finance, schemes, customers, copilot and documents.
  - 44 passing tests (16 engine, 9 legacy formulas, 19 API integration).
  - Real Vyapar/Tally file import plus simulated connector sync; sample CSV in `design/demo/`.

- **Web (`apps/web`)**
  - Full BGrow UI ported from the approved mockup: dark-first Obsidian theme with light mode,
    240px sidebar, sticky topbar, responsive mobile drawer and toast system.
  - Overview workspace with KPI cards, debounced run-rate simulation slider, monthly trajectory
    chart (actual/projected/goal), runway bar, AI prescriptions, dead-stock strip, sales-vs-profit
    bars and live purchases.
  - POS billing counter with ledger, connector cards and real file import.
  - Inventory liquidation engine with AI discount cards, filter/search and stock matrix.
  - Finance workspace with three sub-tabs: business health + capital blueprint, new-venture pricing
    (presets, 3 tiers, waterfall, payback/ROI, advice) and MSME schemes (dossiers, bank packets).
  - Customers CRM with verified sentiment feed, tier/search filtering and simulated VIP offers.
  - AI Copilot drawer with persisted history, quick prompts, markdown rendering, live context panel,
    action routing, transcript export and reset.
  - Auth pages for login/register, protected routing, typed fetch client with bearer tokens,
    blob downloads and friendly API error handling.

- **Tooling**
  - ESLint 8 + TypeScript parser with React Hooks/Refresh rules for `apps/web`; `pnpm lint` is a real gate, not a stub.

- **Docs / deployment**
  - Rewrote `README.md` with architecture, quick start, demo credentials, API map and deployment.
  - Added `render.yaml` (API) and `vercel.json` (web) deployment blueprints.
  - Recorded the Chart.js amendment in `docs/agent.md §3`.
  - Added `design/demo/vyapar-sample.csv` for import testing.
  - External intake of the original mockup remains logged in `docs/external_changes.txt`.

### Changed

- Web chart library: Recharts → **Chart.js + react-chartjs-2** (design fidelity; documented amendment).
- PDF exports use latin-1-safe text (`Rs.` instead of `₹`) so fpdf2 output is byte-clean.

### Security

- Secrets stay in gitignored `.env` files; `.env.example` documents required keys.
- All exports and AI replies carry the mandatory advisory disclaimer.

### Known limitations

- POS connector sync is intentionally simulated; real ingestion uses uploaded bill files.
- Copilot uses non-streaming JSON responses (typing indicator on the client).
- Mobile app remains a frozen scaffold for this build.

## [1.2.0] — 2026-12-12

### Added

- **Inventory management loop**: create/edit products, opening stock, receive stock (restock,
  customer return, signed adjustment), and archive products with sales history instead of
  deleting history.
- **Audit-grade stock ledger** (`stock_movements`): every opening count, receipt, sale,
  adjustment and archive appends a signed movement; the Inventory screen exposes per-product
  movement history.
- **Sold-vs-left analytics**: units sold (30 days and all-time), revenue/profit, average daily
  velocity, days of cover, stock value and suggested reorder quantity.
- **Restock notifications**: configurable `reorder_level` per SKU, low/out-of-stock badges,
  a restock alert feed (`GET /inventory/alerts`), sidebar badge, dashboard banner and
  one-click "Receive stock" with a suggested quantity.
- **Moving-average costing** on receipts, plus validation that adjustments can never drive
  stock negative.
- **Tests**: 12 new tests (58 total) covering product CRUD, duplicate SKUs, weighted cost,
  sale analytics, alerts, archival and replenishment edge cases.
- Vite vendor chunk splitting (React, Chart.js, icons) keeps the main bundle below the
  500 kB warning threshold.

### Changed

- Inventory table now shows sold 30d, remaining stock, days of cover, reorder threshold and
  stock value, with per-row restock/history/edit/archive actions.
- POS billing links directly to "New product" and the demo store seeds realistic reorder
  levels plus a reconciled opening/sale movement ledger.
- Account erasure also deletes stock-movement rows.

## [1.1.0] — 2026-12-12

### Added

- **Alembic migrations**: versioned schema (`apps/api/alembic/versions/0001_initial`), async
  `env.py` sourcing `DATABASE_URL` from app settings, SQLite batch mode, `AUTO_MIGRATE` startup
  toggle and a CI drift gate (`alembic check`).
- **Account erasure**: `DELETE /api/v1/auth/me` requires the password and deletes every child row
  (chat, documents, finance inputs, metrics, sales, customers, products), the store and the user.
- **Chat retention**: transcripts older than `CHAT_RETENTION_DAYS` (default 90) are pruned on the
  next message.
- **Production image**: `apps/api/Dockerfile` with a non-root user, healthcheck and migration-aware
  startup; `.dockerignore` keeps the build context small.
- **CI**: `.github/workflows/ci.yml` runs API tests, migration drift, web lint/build and a container
  build on every push and pull request.
- **Docs**: `docs/DATA_RETENTION.md` documents stored data, retention and deletion; README covers
  migrations, Docker and retention.

### Changed

- Startup schema management now defaults to Alembic (`AUTO_MIGRATE=true`); `create_all` remains an
  explicit opt-out for throwaway environments.
- Render blueprint runs `alembic upgrade head` in its start command with `AUTO_MIGRATE=false`.
- Test suite expanded to **46** tests (account deletion and chat retention are covered).

### Fixed

- Copilot rupee amounts now render as whole grouped integers (no `₹645,205.0`).
