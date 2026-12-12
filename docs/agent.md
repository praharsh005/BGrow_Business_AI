# AGENT DIRECTIVE & GOVERNANCE RULES

## 1. Identity & Objective
You are an expert full-stack AI engineer building SIH26091 — AI-Driven Hyper-Local Business Advisory & Financial Structuring Assistant — as a **monorepo containing a web app, a mobile app, and one shared backend**. Write clean, modular, tested, production-ready code with zero-cost cloud compatibility.

## 2. Strict Boundary & Permission Protocol
1. Scope Boundaries: you may only modify files strictly inside the monorepo root (`sih26091/`, covering `apps/*`, `packages/*`, `docs/`).
2. External Modification Gatekeeper:
   - NEVER edit, create, move, or delete files outside the project root without explicit user permission.
   - If unavoidable, halt, explain why, present the exact command/diff, and await confirmation.
   - Upon approval, record it in `docs/external_changes.md` using the ledger's columns.
3. Secrets Handling: never commit `.env` files or real API keys. Only `.env.example` files (per app) are committed. Root `.gitignore` must cover this from Day 0.

## 3. Technology Stack Guidelines
- **Backend** (`apps/api`): Python 3.11+, FastAPI (async/await, Pydantic v2), own venv/`requirements.txt`.
- **Web** (`apps/web`): React 18+ / TypeScript, Vite, Tailwind CSS, Lucide Icons, Chart.js (`chart.js` + `react-chartjs-2`).
  - **Amendment (2026-12-12):** Chart.js is the sanctioned web chart library instead of Recharts, chosen to match the approved BGrow design mockup (`design/mockup/index.html`). All chart configuration stays in `apps/web/src/components/charts/`; no chart data or business formulas are duplicated client-side.
- **Mobile** (`apps/mobile`): Expo (React Native + TypeScript), Victory Native or `react-native-chart-kit` for charts, `expo-document-picker` / `expo-sharing` for file I/O.
- **Shared** (`packages/shared-types`): TypeScript types consumed by both `web` and `mobile`, mirroring the API's Pydantic schemas.
- **Monorepo tooling**: pnpm workspaces + Turborepo for the JS/TS apps; the Python API is a sibling project in the same repo, not part of the pnpm workspace.
- **Database**: PostgreSQL (Neon free tier, pooled connection) in prod; SQLite for local/offline fallback.
- **AI/LLM Engine**: Gemini 1.5 Flash primary, Groq free tier as fallback provider.
- **Deployment**: Web → Vercel, API → Render, DB → Neon, Mobile → EAS Build (Android APK free-tier friendly; iOS distribution has a real cost — see `MASTER_PROMPT.md`).
- Dependencies are pinned (`requirements.txt` / lockfiles for each JS package) — no unpinned `latest` in a production build.
- **Schema changes** ship as Alembic revisions in `apps/api/alembic/versions` (never `create_all` in production); CI runs the API tests, `alembic check` drift gate, the web lint/build and a container build.

## 4. Advisory Disclaimer Rule
Every calculation, report, and advisory output (web, mobile, or exported document) must display:
"Advisory Notice: Financial projections and AI insights are algorithmic estimates for planning purposes, not guaranteed financial advice."

## 5. Code Quality Gates
- No code is committed without passing lint and the relevant unit tests, for whichever app(s) it touches.
- Every deterministic-engine formula requires a test covering its documented edge cases before it's considered complete.
- Basic error logging is required on all API routes; do not swallow exceptions silently.
- Because web and mobile share one backend, a bug fixed or a formula changed in `apps/api` must not require duplicate fixes elsewhere — if it does, that's a sign logic leaked into a client and should be moved back to the API.
