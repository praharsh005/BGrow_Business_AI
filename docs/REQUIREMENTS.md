# PRODUCT & TECHNICAL REQUIREMENTS SPECIFICATION

## 1. Input Parameters
1. `business_type`: Industry category (enum — drives cost-index and default gross-margin lookups).
2. `location`: City, State, Postal Code, Area type (Tier-1/2/3 — drives hyper-local cost benchmarks).
3. `available_capital`: Liquid starting funds (INR, number, min 0).
4. `expected_monthly_expenses`: Fixed monthly burn (INR, number, min 0).
5. `expected_sales_revenue`: Monthly baseline sales (INR, number, min 0).
6. `business_experience`: Years in industry (integer, min 0).
7. `number_of_employees`: Starting headcount (integer, min 0).
8. `business_goals`: Qualitative objectives (free text, LLM engine only, never the deterministic engine).

**Resolved gap:** Break-Even needs `gross_margin_%`, not in the 8 fields above. Default: derive it from the `business_type` + `location` cost-index lookup (Roadmap Day 6); optional 9th input lets the user override it. Implement in `apps/api` only — both clients just send/receive the same payload shape (see `packages/shared-types`).

All monetary values assume **INR** unless location resolves otherwise.

## 2. Mathematical Financial Formulas
- Break-Even Sales = Fixed Expenses / Gross Margin %
- Working Capital Runway = Working Capital Reserve / Monthly Expenses
- Capital Structuring Benchmark = 50% Capex, 35% Working Capital Reserve, 15% Contingency
- Payback Period = Capital / Monthly Net Profit

**Edge cases the deterministic engine must handle explicitly:**
- Gross Margin % ≤ 0 → "break-even not achievable at current margin," not `inf`/crash.
- Monthly Net Profit ≤ 0 → Payback Period undefined; return a flagged message, not a negative/infinite number.
- Monthly Expenses = 0 → Runway undefined; treat as a data-entry error.

## 3. Universal File Ingestion & Export
- Ingestion: PDF, DOCX, XLSX, CSV, JSON, TXT, Images. Export: PDF, DOCX, XLSX, CSV, JSON.
- Max file size / allowed MIME types enforced server-side in `apps/api` (single source of truth for both clients).
- On mobile, files are picked via `expo-document-picker` and shared/saved via `expo-sharing` / `expo-file-system`; the upload/export contract with the API is identical to web's.
- Every exported document includes the Advisory Disclaimer.

## 4. Platform Requirements
- **Web** (`apps/web`): responsive down to ~360px width; charts via Chart.js (`chart.js` + `react-chartjs-2`; the 2026-12-12 amendment in `docs/agent.md §3` supersedes Recharts to match the approved BGrow mockup); built with Vite + React + TypeScript + Tailwind.
- **Mobile** (`apps/mobile`): Expo (React Native), targeting Android first (free distribution path) with iOS supported via Expo Go/dev client during development; charts via Victory Native or `react-native-chart-kit` (Recharts does not run in React Native); local caching (AsyncStorage) to soften Render's free-tier cold starts; minimum touch target 44x44pt.
- **Shared contract**: `packages/shared-types` holds the TypeScript interfaces for every API request/response so web and mobile can't silently drift out of sync with each other or with the FastAPI Pydantic schemas.

## 5. Non-Functional Requirements
- **Security**: server-side validation on every field; sanitize uploaded file content before parsing; separate rate limits for chat and upload endpoints (shared by both clients, since both hit the same API).
- **Data retention**: financial inputs are session/user-scoped; document retention period and deletion-on-request.
- **Accessibility**: WCAG-AA-reasonable effort on web; native accessibility labels and adequate touch targets on mobile.
- **Testing**: every deterministic-engine formula has unit tests covering the edge cases in §2 before being marked complete — this covers both clients at once since they share the backend.

## 6. Inventory Management & Replenishment (2026-12-12 addition)
The store owner must run the full stock loop from the web app without a spreadsheet:
- **Add product**: name, SKU (unique per store, auto-generated when blank), category, opening
  stock, cost, selling price, reorder level and supplier. Opening stock is written as the first
  entry of an append-only `stock_movements` ledger.
- **Receive stock**: restock/purchase, customer return or signed adjustment with an optional
  unit cost and note. Receipts update the weighted-average cost and can never drive stock below
  zero; editing a product never mutates stock directly.
- **Sold vs remaining**: each SKU shows units sold in the last 30 days and all-time, revenue and
  profit, average daily velocity, days of cover, stock value and suggested reorder quantity.
- **Restock notifications**: a per-SKU `reorder_level` drives low/out-of-stock badges, a restock
  alert feed (`GET /inventory/alerts`), a sidebar count badge and a dashboard banner. Suggested
  quantities target roughly 21 days of recent demand.
- **Archive vs delete**: products with recorded sales are soft-archived so history survives;
  unsold products are hard-deleted. Account erasure deletes the ledger too.
- **Auditability**: every movement (opening, restock, return, sale, adjustment, archive) is
  timestamped with an optional reference/note and is visible from the Inventory screen.
- **Testing**: replenishment math (`stock_status`, `days_of_cover`, `suggested_reorder_qty`,
  `weighted_average_cost`) has dedicated edge-case tests, plus API tests for CRUD, duplicate
  SKUs, receipts, alerts and archiving.
