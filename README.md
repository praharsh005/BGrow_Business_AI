# SIH26091 — BGrow: AI-Driven Hyper-Local Business Advisory & Financial Structuring

BGrow is a full-stack advisory workspace for small Indian retailers. It fuses POS billing,
inventory velocity, customer loyalty and MSME finance into one deterministic advisory engine,
with an AI copilot that grounds every answer in the merchant's live numbers.

**Brand:** BGrow · **Project ID:** SIH26091 · **Scope in this build:** web + API (mobile stays frozen).

---

## What works

| Area | Capability |
| --- | --- |
| Auth | Register / login with bcrypt-hashed passwords and JWT bearer tokens; password-confirmed account deletion |
| Overview | Live sales, profit, stock, rating KPIs; 30-day forecast; trajectory chart; runway bar; AI prescriptions; dead-stock alerts; recent bills |
| POS | Direct billing that atomically decrements stock, upserts the customer, updates daily metrics, and appends the ledger |
| Connectors | Simulated Vyapar / Tally / Shopify sync **plus real CSV / XLSX / JSON / TXT / PDF bill import** |
| Inventory | Product create/edit/archive, stock receipts with moving-average cost, movement ledger, sold-vs-left analytics, days of cover, low/out-of-stock reorder alerts, search/filter, AI festival discounts (individual or bulk) |
| Finance | Past-vs-present health score, refinance savings, monthly capital blueprint, new-venture 3-tier pricing with waterfall/payback/ROI |
| MSME schemes | Match-scored MUDRA / CGTMSE / PMEGP / state schemes, eligibility dossier modal, downloadable bank packet (PDF/DOCX/TXT) |
| Customers | POS-verified ratings, recent feedback, searchable tiered directory, simulated 15% WhatsApp offer |
| AI Copilot | Gemini → Groq → deterministic-rule fallback; live-context prompt; quick prompts; actions; transcript export; reset; 90-day transcript retention |
| Exports | PDF / DOCX / XLSX / CSV / JSON / TXT reports, scheme packets and chat transcripts, all with the advisory disclaimer |

Every calculation lives in `apps/api`; the web client only renders API payloads.

---

## Repository layout

```
AI_B/
├─ apps/
│  ├─ api/                 FastAPI + async SQLAlchemy backend (all business logic)
│  │  ├─ app/core/         Settings, JWT/bcrypt security, disclaimer constant
│  │  ├─ app/db/           Models, async engine, Alembic runner, demo seed
│  │  ├─ app/engine/       Deterministic formulas (+ edge-case tests)
│  │  ├─ app/routers/      auth, overview, pos, inventory, finance, schemes, customers, copilot, documents
│  │  ├─ app/services/     Overview builder, sales pipeline, ingestion, exports, copilot providers
│  │  ├─ alembic/          Versioned schema migrations (authoritative)
│  │  ├─ Dockerfile        Non-root production image with healthcheck
│  │  └─ tests/            58 passing tests (engine + API integration)
│  ├─ web/                 Vite + React 18 + TypeScript + Tailwind + Chart.js (BGrow UI)
│  └─ mobile/              Frozen scaffold; still compiles, no UI work in this build
├─ packages/shared-types/  TypeScript contract mirror (web/mobile)
├─ design/mockup/          Approved BGrow design source (read-only reference)
├─ design/demo/            Sample Vyapar-style CSV for import testing
├─ docs/                   Governance, requirements, roadmap, retention, audit ledger
├─ .github/workflows/      CI: API tests + migration drift, web lint/build, container build
├─ render.yaml             Render blueprint for the API
└─ vercel.json             Vercel build for the web app
```

---

## Quick start

### 1. Backend (`apps/api`)

```powershell
cd apps/api
python -m venv venv
.\venv\Scripts\Activate.ps1        # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
Copy-Item .env.example .env        # then edit values (see below)
.\venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

- Health check: <http://localhost:8000/health>
- Interactive docs: <http://localhost:8000/docs>
- The SQLite database `sih26091.db` is created by **Alembic migrations**, then seeded with the
  demo store, automatically on first start. To apply schema changes manually:
  `.\venv\Scripts\python.exe -m alembic upgrade head`.

Run the test suite:

```powershell
cd apps/api
.\venv\Scripts\python.exe -m pytest -q     # 58 passed
```

### 2. Web (`apps/web`)

```powershell
pnpm install                              # repo root
pnpm dev:web                              # http://localhost:5173
# or: pnpm --filter @sih26091/web dev
```

`apps/web/.env.example` defaults to `VITE_API_URL=http://localhost:8000`. The Vite dev server
also proxies `/api` to port 8000, so either absolute or relative calls work locally.

### 3. Demo account

| Email | Password |
| --- | --- |
| `demo@bgrow.in` | `demo1234` |

The demo store **RoopSangam Lifestyle** (Hyderabad, GST verified) ships with 6 apparel SKUs,
8 historical bills, 5 loyalty customers and 7 days of metrics, so every screen is populated.
New registrations receive the same seeded catalogue under their own store name.

---

## Environment variables (`apps/api/.env`)

| Key | Purpose |
| --- | --- |
| `DATABASE_URL` | `sqlite+aiosqlite:///./sih26091.db` locally; Neon/Postgres async URL in prod |
| `AUTO_MIGRATE` | `true` runs `alembic upgrade head` on startup; set `false` when the start command owns migrations |
| `CHAT_RETENTION_DAYS` | Transcript retention window (default 90 days; older messages are pruned on the next chat) |
| `JWT_SECRET` | Long random signing secret — **change in production** |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Token lifetime (default 60) |
| `GEMINI_API_KEY` / `GROQ_API_KEY` | Optional. Without keys the copilot uses deterministic rules |
| `LLM_PRIMARY_PROVIDER` / `LLM_FALLBACK_PROVIDER` | `gemini` → `groq` |
| `CORS_ORIGINS` | Comma-separated allowed origins (include the web URL) |
| `MAX_UPLOAD_SIZE_MB`, `ALLOWED_UPLOAD_TYPES` | Import guardrails |
| `RATE_LIMIT_*` | Sliding-window limits for default routes, chat and uploads |

`.env` files are gitignored; only `.env.example` is committed. Never put real keys in the repo.

---

## API surface

All routes are prefixed with `/api/v1` except `/health` and the legacy `/api/financial-summary`.

| Router | Routes |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `DELETE /auth/me` (password-confirmed erasure) |
| Overview | `GET /overview` (optional `?daily_run_rate=` simulation) |
| POS | `GET /pos/ledger`, `POST /pos/sales`, `POST /pos/sync`, `POST /pos/import`, `GET /pos/connectors` |
| Inventory | `GET/POST /inventory`, `PUT/DELETE /inventory/{id}`, `POST /inventory/{id}/stock`, `GET /inventory/{id}/movements`, `GET /inventory/alerts`, `POST /inventory/{id}/discount`, `POST /inventory/discount-all` |
| Finance | `GET/PUT /finance/inputs`, `GET /finance/health`, `POST /finance/pricing`, `GET /finance/presets` |
| Schemes | `GET /schemes`, `GET /schemes/{id}/dossier`, `GET/POST /schemes/{id}/packet` |
| Customers | `GET /customers`, `GET /customers/sentiment`, `POST /customers/{id}/offer` |
| Copilot | `POST /copilot/chat`, `GET/DELETE /copilot/history`, `GET /copilot/export` |
| Documents | `GET /documents/report`, `GET /documents/disclaimer` |

Import accepts CSV, XLSX/XLSM, JSON, TXT and PDF, with fuzzy header aliases for customer, phone,
item, qty, amount, rating and source. Unknown products are skipped and reported, never invented.

---

## Testing

- `apps/api/tests/test_engine.py` — 16 deterministic formula tests, including design-number parity and zero/negative edge cases.
- `apps/api/tests/test_formulas.py` — 9 legacy benchmark tests retained for the original engine formulas.
- `apps/api/tests/test_api.py` — 29 integration tests covering auth, account erasure, chat retention, overview simulation, POS mutations, inventory CRUD/stock receipts/alerts/archiving, imports, finance, schemes, exports and the legacy endpoint.
- `apps/api/tests/test_inventory_engine.py` — stock status, days-of-cover, suggested reorder and moving-average cost edge cases.
- `apps/web` — `pnpm --filter @sih26091/web build` runs `tsc` and the production Vite build; `pnpm --filter @sih26091/web lint` runs ESLint over the app.
- CI (`.github/workflows/ci.yml`) — on every push/PR: pytest, `alembic upgrade head && alembic check` drift gate, web lint/build, and a Docker image build.
- Data handling is documented in `docs/DATA_RETENTION.md`.

Manual smoke checks performed against the live stack: login, dashboard KPIs/charts, POS sale,
CSV import, bulk discounts, health-score recalculation, all three pricing presets, scheme dossier
and packet download, customer offer, copilot conversation, theme toggle, logout and registration.

---

## Deployment

**API → Render** (`render.yaml`): Python service rooted at `apps/api`, start command
`alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`, with
`DATABASE_URL` pointing at Neon (pooled async connection string), a generated `JWT_SECRET`,
and LLM keys set in the dashboard. `AUTO_MIGRATE=false` because the start command owns
migrations.

**API → Docker** (`apps/api/Dockerfile`): `docker build -t bgrow-api apps/api`, then run with
`-e DATABASE_URL=... -e JWT_SECRET=... -p 8000:8000`. The image runs as a non-root user,
applies migrations on startup and exposes a `/health` healthcheck.

**Web → Vercel** (`vercel.json`): builds `@sih26091/web`, serves `apps/web/dist`, rewrites all
paths to `index.html` for client-side routing. Set `VITE_API_URL` to the Render API URL.

**Database → Neon**: Postgres free tier. The schema is versioned with Alembic
(`apps/api/alembic/versions`); run `alembic upgrade head` after deploying new revisions.
CI fails if models drift from migrations (`alembic check`).

**Data lifecycle**: chat transcripts prune after `CHAT_RETENTION_DAYS`; merchants can erase
their account and all child rows via `DELETE /auth/me`. See `docs/DATA_RETENTION.md`.

---

## Governance & design provenance

- `docs/agent.md` defines scope boundaries, the advisory-disclaimer rule and the quality gates.
  It records the **Chart.js amendment** (2026-12-12) replacing Recharts to match the approved design.
- The approved BGrow mockup is preserved at `design/mockup/index.html`; the original external file
  was copied, never modified.
- Any change outside this repository is logged in `docs/external_changes.txt` with an ISO timestamp
  and approval reference.
- All outputs end with: *“Advisory Notice: Financial projections and AI insights are algorithmic
  estimates for planning purposes, not guaranteed financial advice.”*
