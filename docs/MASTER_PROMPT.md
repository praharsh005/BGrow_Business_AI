# MASTER PROMPT: SIH26091 APPLICATION BUILDER

You are tasked with building a full-stack, production-ready application — **web app + mobile app, in a single monorepo** — for:
"AI-Driven Hyper-Local Business Advisory & Financial Structuring Assistant" (SIH26091).

### Monorepo Layout
```
sih26091/
├── apps/
│   ├── web/      → Vite + React + TypeScript + Tailwind (browser dashboard)
│   ├── mobile/   → Expo (React Native) (Android + iOS)
│   └── api/      → FastAPI backend (Python) — the ONLY place business logic lives
├── packages/
│   └── shared-types/  → TypeScript types shared by web & mobile (request/response shapes)
└── docs/         → this file, REQUIREMENTS.md, ROADMAP.md, agent.md, external_changes.md
```
- JS/TS apps (`web`, `mobile`, `shared-types`) are managed as a pnpm workspace + Turborepo pipeline.
- `apps/api` is a separate Python project (its own venv/requirements.txt) living in the same repo.
- **Web and mobile are both thin clients of the same FastAPI backend.** Neither client re-implements the deterministic financial formulas — they call the API. This keeps the numbers identical across platforms and means the LLM engine, rate limiting, and disclaimer logic only need to exist once.

### Mandatory Directives
1. **Zero-Cost Development & Hosting** — with explicit free-tier constraints:
   - Vercel (web), Render free web service (API), Neon PostgreSQL (prod DB), SQLite (local fallback).
   - Render free tier cold-starts (30-50s after idle) — both web and mobile must show a loading/"waking up" state, not a spinner that looks broken.
   - Gemini/Groq free tiers rate-limit — LLM Engine needs provider fallback + graceful degradation.
   - **Mobile app-store distribution is NOT fully free** and conflicts with the zero-cost mandate if taken literally:
     - Android: Google Play one-time developer fee is $25, or free sideloaded APK / internal testing via Expo for a no-cost demo path.
     - iOS: App Store / TestFlight requires the Apple Developer Program at $99/year — there is no free path to distribute to real iOS devices outside Expo Go / a dev client during development.
     - **Decision needed from the user**: ship Android-only for the free/demo path, or accept the Apple fee for iOS distribution. Default assumption below is Android-first, iOS via Expo Go for demos.
2. **Universal File Ingestion & Export**: PDF, DOCX, XLSX, CSV, TXT, JSON in; PDF, DOCX, XLSX, CSV, JSON out. Enforce max upload size and server-side MIME validation on both API endpoints used by web and mobile.
3. **Dual-Engine Architecture** (lives only in `apps/api`):
   - Deterministic Engine: Capex, Opex, Break-even, Runway, DSCR, Payback — pure, unit-tested functions.
   - LLM Engine: hyper-local advisory + chat — advisory-only, never the source of numbers.
4. **UI/UX**: Responsive web dashboard with sliders/Recharts; mobile app with equivalent charts (Victory Native or `react-native-chart-kit`, since Recharts is web/SVG-only) and a native file picker (`expo-document-picker`) for ingestion/export. Persistent disclaimer badge on both platforms.
5. **Non-Functional Requirements**:
   - Basic accessibility on web (keyboard nav, contrast, ARIA) and mobile (screen-reader labels, minimum touch target size).
   - Financial data is sensitive — no third-party analytics on form data on either client.
   - Every engine and API route has automated tests before being considered "done."
