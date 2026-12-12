# PRODUCTION ROADMAP (Monorepo: Web + Mobile)

> Testing is interleaved into each build day, not deferred. A formula or endpoint isn't "done" until its tests pass. Because web and mobile share one backend, most engine work happens once in `apps/api`; each client just needs its own UI + a client for the shared contract.

## Week 0 — Monorepo & Shared Contract (NEW)
- Day 0a: Init monorepo — pnpm workspaces + Turborepo for `apps/web`, `apps/mobile`, `packages/shared-types`; separate Python venv for `apps/api`. Root `.gitignore`, lint/format tooling (Ruff/Black for API, ESLint/Prettier for JS/TS).
- Day 0b: Define `packages/shared-types` — TypeScript interfaces for the business-profile payload and every financial-summary response, mirrored by Pydantic schemas in `apps/api`.

## Week 1 — Foundation & Core Engines (Backend, shared by both clients)
- Day 1: FastAPI project structure in `apps/api`; health-check route; CORS from env.
- Day 2: Business-profile schema (8 inputs + optional gross-margin override) with server-side validation; matching form on Web (basic) and Mobile (basic) using `shared-types`.
- Day 3: Deterministic Financial Engine (Capex, Break-even, 36-Month Projections) + unit tests for every formula and edge case in `REQUIREMENTS.md` §2.
- Day 4: Universal File Ingestion (PDF, DOCX, XLSX, CSV) with MIME/size validation + tests; wire the mobile picker (`expo-document-picker`) to the same endpoint web uses.
- Day 5: Week 1 integration testing across both clients against the one API.

## Week 2 — Localized Intelligence & Analytical Services
- Day 6: Hyper-Local cost index lookup (Tier-1/2/3 benchmarks) — also the source of default Gross Margin %. Document data provenance.
- Day 7: Business Feasibility scoring engine (0–100) + boundary tests.
- Day 8: Risk matrix & sensitivity analysis (±10/20/30% stress ranges).
- Day 9: Recommendation engine (working capital & government scheme matching).
- Day 10 (Web): Chart.js visualizer + accessibility pass (Chart.js supersedes Recharts per the 2026-12-12 amendment in `docs/agent.md §3`).
- Day 10 (Mobile): Victory Native / `react-native-chart-kit` equivalent charts, same data shape from the API.

## Week 3 — AI Integration & Universal Export Pipeline
- Day 11: LLM Provider integration (Gemini primary / Groq fallback) with rate-limit handling + graceful degradation — one implementation, both clients benefit.
- Day 12 (Web): Streaming advisor chat UI.
- Day 12 (Mobile): Chat UI (non-streaming or chunked polling if RN streaming setup is more effort than it's worth at this stage).
- Day 13: Automated multi-section business plan generator; disclaimer injected into every generated document.
- Day 14: Universal Exporter (PDF, DOCX, XLSX, CSV, JSON) + tests verifying disclaimer presence and parity between dashboard numbers and exported numbers.
- Day 15: End-to-end journey test on both web and mobile (form → engine → chat → export).

## Week 4 — Hardening, Deployment & Presentation
- Day 16: Security, rate limiting, CORS validation, secrets audit.
- Day 17 (Web): UI/UX refinement, theme polish, accessibility re-check.
- Day 17 (Mobile): Native UI polish, safe-area handling, touch-target audit.
- Day 18: Deploy — API to Render, Web to Vercel, DB to Neon; confirm cold-start UX is handled on both clients.
- Day 19 (Mobile): Build Android APK via EAS Build (free tier) for sideload/demo distribution; iOS via Expo Go for the demo if the Apple fee isn't approved (see `MASTER_PROMPT.md`).
- Day 20: Documentation, Swagger API docs, PPT deck.
- Day 21: **Buffer + bug-fix day** — reserved for issues found in dry runs, not new features.
- Day 22: Hackathon demo dry runs (web + mobile).
