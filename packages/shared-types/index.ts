/**
 * Shared request/response types for web and mobile.
 * Mirrors apps/api/app/schemas.py — if these two drift apart, that's a bug
 * (see docs/agent.md §5: "if a client needs a duplicate fix, logic leaked").
 */

export type AreaType = "tier-1" | "tier-2" | "tier-3";

/** Body for `DELETE /api/v1/auth/me` — password-confirmed, irreversible erasure. */
export interface DeleteAccountRequest {
  password: string;
}

export interface BusinessProfile {
  business_type: string;
  location_city: string;
  location_state: string;
  location_postal_code: string;
  location_area_type: AreaType;
  available_capital: number;
  expected_monthly_expenses: number;
  expected_sales_revenue: number;
  business_experience_years: number;
  number_of_employees: number;
  business_goals: string;
  /** Optional override for the derived hyper-local gross margin default. */
  gross_margin_percent_override?: number;
}

export interface FinancialSummary {
  break_even_sales: number | null;
  break_even_note: string | null;
  working_capital_runway_months: number | null;
  runway_note: string | null;
  capex_allocation: number;
  working_capital_allocation: number;
  contingency_allocation: number;
  payback_period_months: number | null;
  payback_note: string | null;
  disclaimer: string;
}
