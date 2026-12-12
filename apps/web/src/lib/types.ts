/** API contract types — mirror apps/api/app/schemas.py and service payloads. */

export interface StoreInfo {
  id: number;
  name: string;
  city: string;
  state: string;
  area_type: string;
  gst_verified: boolean;
  monthly_goal: number;
  daily_target: number;
  avg_gross_margin?: number;
  fixed_daily_overhead?: number;
}

export interface User {
  id: number;
  email: string;
  name: string;
  store: StoreInfo | null;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface Kpis {
  daily_sales: number;
  daily_profit: number;
  daily_margin_pct: number;
  daily_target: number;
  tx_count: number;
  stock_units: number;
  stock_value: number;
  slow_count: number;
  rating: number;
  review_count: number;
}

export interface Forecast {
  projected_revenue: number;
  projected_profit: number;
  net_margin_pct: number;
  pace_pct: number;
  target_diff: number;
  needed_daily: number;
  goal_cross_day: number | null;
  break_even_day: number | null;
  status: "ON TRACK" | "PACE GAP" | "LOSS RISK";
  remaining_days: number;
  monthly_to_date: number;
  goal: number;
  daily_run_rate: number;
  day_of_month: number;
  days_in_month: number;
}

export interface Runway {
  earned: number;
  projected_earned: number;
  goal: number;
  scale_max: number;
  earned_pct: number;
  projected_pct: number;
  goal_pct: number;
}

export interface Prescription {
  icon: string;
  badge: string;
  title: string;
  desc: string;
  action_label: string;
  action_route: string;
}

export interface RecentPurchase {
  id: number;
  customer: string;
  item: string;
  qty: number;
  amount: number;
  profit: number;
  time: string;
}

export interface Series {
  labels: string[];
  sales: number[];
  profit: number[];
}

export interface Trajectory {
  labels: string[];
  actual: Array<number | null>;
  projected: Array<number | null>;
  goal: number[];
}

export interface Overview {
  store: StoreInfo;
  kpis: Kpis;
  forecast: Forecast;
  runway: Runway;
  prescriptions: Prescription[];
  deadstock: { count: number; locked_capital: number; message: string };
  recent_purchases: RecentPurchase[];
  sales_series: Series;
  trajectory: Trajectory;
  stock_turnover: number;
  disclaimer: string;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  category: string;
  stock: number;
  cost: number;
  price: number;
  days_unsold: number;
  velocity: string;
  discount_pct: number;
  discount_applied: boolean;
  reorder_level: number;
  supplier: string;
  is_active: boolean;
  sold_units: number;
  sold_units_30d: number;
  revenue_30d: number;
  profit_30d: number;
  avg_daily_sold: number;
  days_cover: number | null;
  suggested_reorder: number;
  stock_status: "out" | "low" | "healthy";
  stock_value: number;
}

export interface ProductInput {
  sku?: string | null;
  name: string;
  category: string;
  stock?: number;
  cost: number;
  price: number;
  reorder_level: number;
  supplier: string;
}

export interface ProductUpdateInput {
  sku?: string;
  name?: string;
  category?: string;
  cost?: number;
  price?: number;
  reorder_level?: number;
  supplier?: string;
}

export interface StockReceiveInput {
  quantity: number;
  movement_type?: "restock" | "return" | "adjustment";
  unit_cost?: number;
  note?: string;
  supplier?: string;
}

export interface StockMovement {
  id: number;
  product_id: number;
  kind: string;
  qty: number;
  unit_cost: number;
  note: string;
  reference: string;
  created_at: string;
}

export interface StockAlerts {
  count: number;
  out_of_stock_count: number;
  low_stock_count: number;
  restock_value: number;
  alert_products: Product[];
}

export interface Sale {
  id: number;
  customer_name: string;
  customer_phone: string;
  item_name: string;
  qty: number;
  amount: number;
  profit: number;
  rating: number;
  source: string;
  payment_mode: string;
  created_at: string;
}

export interface Customer {
  id: number;
  name: string;
  phone: string;
  visits: number;
  total_spend: number;
  last_item: string;
  tier: string;
  rating: number;
}

export interface Sentiment {
  rating: number;
  total_reviews: number;
  reviews: Array<{
    customer: string;
    rating: number;
    item: string;
    source: string;
  }>;
}

export interface FinanceInputs {
  past_rev: number;
  past_margin: number;
  past_debt: number;
  present_margin: number;
  present_rev: number | null;
  debt_rate: number;
  manual_override: boolean;
}

export interface FinanceHealth {
  inputs: FinanceInputs;
  live_revenue: number;
  present_rev: number;
  growth_pct: number;
  health_score: number;
  verdict: string;
  structure: {
    restock: number;
    fixed_operations: number;
    debt_and_tax: number;
    retained_profit: number;
    items: Array<{ label: string; pct: number; product_pct?: number }>;
  };
  refinance: { annual_savings: number; monthly_savings: number; target_rate_pct: number };
  disclaimer: string;
}

export interface Scheme {
  id: string;
  category: string;
  badge: string;
  match_score: number;
  title: string;
  limit: string;
  interest: string;
  subsidy: string;
  desc: string;
}

export interface SchemeDossier {
  scheme: Scheme;
  merchant: { name: string; city: string; state: string; gst_verified: boolean };
  annualized_run_rate: number;
  health_score: number;
  today: Kpis;
  refinance: { annual_savings: number; monthly_savings: number; target_rate_pct: number };
  disclaimer: string;
}

export interface PricingInputs {
  category: string;
  investment: number;
  rent: number;
  workers: number;
  wage_per_worker: number;
  overheads: number;
  unit_cost: number;
  monthly_units: number;
  target_profit: number;
}

export interface PricingResult extends PricingInputs {
  total_wages: number;
  total_fixed: number;
  fixed_per_unit: number;
  daily_units: number;
  profit_per_unit: number;
  break_even_price: number;
  optimal_price: number;
  festival_mrp: number;
  monthly_revenue: number;
  gross_margin_pct: number;
  markup_pct: number;
  break_even_units: number;
  break_even_daily: number;
  payback_months: number | null;
  annual_roi_pct: number;
  rent_ratio_pct: number;
  bundle_2_price: number;
  bundle_2_profit: number;
  viability: string;
  waterfall: Record<"cost" | "wages" | "rent" | "overheads" | "profit", { value: number; pct: number }>;
  capital_split: { stock: number; setup: number; runway: number };
  advice: Array<{ title: string; body: string }>;
  disclaimer: string;
}

export interface ChatAction {
  label: string;
  route: string;
}

export interface ChatMessage {
  id?: number;
  role: "user" | "assistant";
  content: string;
  actions: ChatAction[];
  created_at?: string;
}

export interface Connector {
  name: string;
  mode: string;
  description: string;
  status: string;
  icon: string;
}
