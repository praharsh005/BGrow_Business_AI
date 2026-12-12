"""Deterministic financial engine — pure functions only (no I/O, no LLM).

Every function here is covered by tests in apps/api/tests/. Web and mobile are
thin clients: they render these numbers, they never recompute them.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Optional


# --------------------------------------------------------------------------- #
# Legacy core formulas (docs/REQUIREMENTS.md §2)
# --------------------------------------------------------------------------- #
@dataclass
class BreakEvenResult:
    value: Optional[float]
    note: Optional[str] = None


@dataclass
class RunwayResult:
    value: Optional[float]
    note: Optional[str] = None


@dataclass
class PaybackResult:
    value: Optional[float]
    note: Optional[str] = None


def break_even_sales(fixed_expenses: float, gross_margin_percent: float) -> BreakEvenResult:
    """Break-Even Sales = Fixed Expenses / Gross Margin %"""
    if gross_margin_percent <= 0:
        return BreakEvenResult(
            value=None,
            note="Break-even is not achievable at a zero or negative gross margin.",
        )
    return BreakEvenResult(value=fixed_expenses / (gross_margin_percent / 100))


def working_capital_runway(
    working_capital_reserve: float, monthly_expenses: float
) -> RunwayResult:
    """Working Capital Runway (months) = Reserve / Monthly Expenses"""
    if monthly_expenses <= 0:
        return RunwayResult(
            value=None,
            note="Monthly expenses must be greater than zero to calculate runway.",
        )
    return RunwayResult(value=working_capital_reserve / monthly_expenses)


def capital_structuring_benchmark(available_capital: float) -> dict:
    """Fixed 50/35/15 Capex / Working Capital / Contingency split."""
    return {
        "capex_allocation": round(available_capital * 0.50, 2),
        "working_capital_allocation": round(available_capital * 0.35, 2),
        "contingency_allocation": round(available_capital * 0.15, 2),
    }


def payback_period(capital: float, monthly_net_profit: float) -> PaybackResult:
    """Payback Period (months) = Capital / Monthly Net Profit"""
    if monthly_net_profit <= 0:
        return PaybackResult(
            value=None,
            note="Payback period is undefined while monthly net profit is zero or negative.",
        )
    return PaybackResult(value=capital / monthly_net_profit)


def debt_service_coverage_ratio(
    monthly_net_operating_income: float, monthly_debt_service: float
) -> dict:
    """DSCR = NOI / Debt Service. Values below 1.0 mean the business cannot service debt."""
    if monthly_debt_service <= 0:
        return {"value": None, "note": "No debt service obligation — DSCR not applicable."}
    return {"value": round(monthly_net_operating_income / monthly_debt_service, 2), "note": None}


def project_months(
    start_revenue: float, monthly_growth_percent: float, months: int = 36
) -> list[float]:
    """Compound revenue projection used by the 36-month chart."""
    if months < 1:
        return []
    growth = 1 + monthly_growth_percent / 100
    return [round(start_revenue * (growth**i), 2) for i in range(months)]


# --------------------------------------------------------------------------- #
# Telemetry / forecasting (Overview tab)
# --------------------------------------------------------------------------- #
def telemetry(
    day_of_month: int,
    days_in_month: int,
    monthly_to_date: float,
    monthly_goal: float,
    daily_run_rate: float,
    gross_margin: float,
    fixed_daily_overhead: float,
) -> dict:
    """Projected month-end revenue/profit, pace and status.

    Edge cases: zero/negative run-rate yields no goal-cross day, never inf/NaN.
    """
    remaining_days = max(0, days_in_month - day_of_month)
    margin = max(0.0, min(float(gross_margin), 1.0))
    run_rate = max(0.0, float(daily_run_rate))

    projected_revenue = monthly_to_date + run_rate * remaining_days
    projected_profit = projected_revenue * margin - fixed_daily_overhead * days_in_month

    pace_pct = (projected_revenue / monthly_goal * 100) if monthly_goal > 0 else 0.0
    target_diff = projected_revenue - monthly_goal

    needed_daily = (
        max(0.0, math.ceil((monthly_goal - monthly_to_date) / remaining_days))
        if remaining_days > 0
        else 0.0
    )

    goal_cross_day = None
    if run_rate > 0 and projected_revenue >= monthly_goal and monthly_goal > monthly_to_date:
        days_to_cross = math.ceil((monthly_goal - monthly_to_date) / run_rate)
        goal_cross_day = min(days_in_month, day_of_month + days_to_cross)

    if projected_profit < 0:
        status = "LOSS RISK"
    elif target_diff < 0:
        status = "PACE GAP"
    else:
        status = "ON TRACK"

    # First day of the month on which cumulative gross profit covers fixed overheads.
    daily_gross_profit = run_rate * margin
    fixed_month_monthly = fixed_daily_overhead * days_in_month
    break_even_day = (
        min(days_in_month, math.ceil(fixed_month_monthly / daily_gross_profit))
        if daily_gross_profit > 0
        else None
    )

    return {
        "projected_revenue": round(projected_revenue, 2),
        "projected_profit": round(projected_profit, 2),
        "net_margin_pct": round((projected_profit / projected_revenue * 100) if projected_revenue > 0 else 0.0, 1),
        "pace_pct": round(pace_pct, 1),
        "target_diff": round(target_diff, 2),
        "needed_daily": needed_daily,
        "goal_cross_day": goal_cross_day,
        "break_even_day": break_even_day,
        "status": status,
        "remaining_days": remaining_days,
        "monthly_to_date": round(monthly_to_date, 2),
    }


def trajectory_series(
    day_of_month: int,
    days_in_month: int,
    monthly_to_date: float,
    daily_run_rate: float,
    monthly_goal: float,
    checkpoints: Optional[list[int]] = None,
) -> dict:
    """Cumulative revenue: actual up to today, projected afterwards, plus the goal line."""
    if checkpoints is None:
        checkpoints = [1, 5, 9, 13, 17, 21, 25, days_in_month]
    checkpoints = sorted({min(days_in_month, max(1, int(c))) for c in checkpoints})

    run_rate = max(0.0, float(daily_run_rate))
    avg_daily = (monthly_to_date / day_of_month) if day_of_month > 0 else 0.0

    actual: list[Optional[float]] = []
    projected: list[Optional[float]] = []
    for cp in checkpoints:
        if cp <= day_of_month:
            actual.append(round(avg_daily * cp, 2))
            projected.append(None)
        else:
            actual.append(None)
            projected.append(round(monthly_to_date + run_rate * (cp - day_of_month), 2))

    return {
        "labels": [f"D{d}" for d in checkpoints],
        "actual": actual,
        "projected": projected,
        "goal": [round(monthly_goal, 2) for _ in checkpoints],
    }


# --------------------------------------------------------------------------- #
# Finance & Growth tab
# --------------------------------------------------------------------------- #
def health_score(past_margin_pct: float, present_margin_pct: float, growth_pct: float) -> int:
    """Composite 0-100 score, deliberately clamped to a believable band."""
    raw = 65 + (present_margin_pct - past_margin_pct) * 1.4 + growth_pct * 0.25
    return int(min(98, max(52, round(raw))))


def capital_structure(monthly_revenue: float) -> dict:
    """Recommended monthly cash-flow split shown in the Finance tab."""
    revenue = max(0.0, monthly_revenue)
    return {
        "restock": round(revenue * 0.52, 2),
        "fixed_operations": round(revenue * 0.18, 2),
        "debt_and_tax": round(revenue * 0.12, 2),
        "retained_profit": round(revenue * 0.18, 2),
        "items": [
            {"label": "Fast-Moving Restock Pool", "pct": 52, "product_pct": 0},
            {"label": "Fixed Operations & Staff Payroll", "pct": 18},
            {"label": "Debt Refinance & GST Sinking Fund", "pct": 12},
            {"label": "Net Retained Profit & Surplus", "pct": 18},
        ],
    }


def refinance_savings(
    debt: float, current_rate_pct: float, target_rate_pct: float = 9.2
) -> dict:
    """Annual interest saved by refinancing higher-cost debt at a scheme rate."""
    debt = max(0.0, debt)
    saving_rate = max(0.0, current_rate_pct - target_rate_pct)
    annual_savings = round(debt * saving_rate / 100, 2)
    return {
        "annual_savings": annual_savings,
        "monthly_savings": round(annual_savings / 12, 2),
        "target_rate_pct": target_rate_pct,
    }


def new_venture_pricing(
    category: str,
    investment: float,
    rent: float,
    workers: int,
    wage_per_worker: float,
    overheads: float,
    unit_cost: float,
    monthly_units: int,
    target_profit: float,
) -> dict:
    """Three-tier pricing assessor + per-unit waterfall + payback/ROI.

    Guards against division by zero for units/cost/investment.
    """
    units = max(1, int(monthly_units))
    unit_cost = max(1.0, float(unit_cost))
    investment = max(0.0, float(investment))
    rent = max(0.0, float(rent))
    overheads = max(0.0, float(overheads))
    target_profit = max(0.0, float(target_profit))
    workers = max(0, int(workers))
    wage_per_worker = max(0.0, float(wage_per_worker))

    total_wages = workers * wage_per_worker
    total_fixed = rent + total_wages + overheads
    fixed_per_unit = total_fixed / units
    profit_per_unit = target_profit / units

    break_even_price = math.ceil(unit_cost + fixed_per_unit)
    optimal_price = math.ceil(unit_cost + fixed_per_unit + profit_per_unit)
    festival_mrp = math.ceil(optimal_price / 0.85)

    monthly_revenue = optimal_price * units
    gross_margin_pct = round((optimal_price - unit_cost) / optimal_price * 100, 1)
    markup_pct = round((optimal_price - unit_cost) / unit_cost * 100, 1)

    contribution = max(1.0, optimal_price - unit_cost)
    break_even_units = math.ceil(total_fixed / contribution)
    break_even_daily = math.ceil(break_even_units / 30)

    payback_months = round(investment / target_profit, 1) if target_profit > 0 else None
    annual_roi_pct = round((target_profit * 12) / investment * 100, 1) if investment > 0 else 0.0

    # Per-unit waterfall shares (percent of the optimal price).
    p_cost = round(unit_cost / optimal_price * 100)
    p_wage = round((total_wages / units) / optimal_price * 100)
    p_rent = round((rent / units) / optimal_price * 100)
    p_over = round((overheads / units) / optimal_price * 100)
    p_profit = max(1, 100 - (p_cost + p_wage + p_rent + p_over))

    rent_ratio = round(rent / monthly_revenue * 100, 1) if monthly_revenue > 0 else 0.0
    bundle_price = round(optimal_price * 2 * 0.92)
    bundle_profit = round(bundle_price - unit_cost * 2 - fixed_per_unit)

    viability = "HIGH MARKUP" if markup_pct > 120 else "STRONG VIABILITY"

    if rent_ratio > 12:
        rent_advice = (
            "Slightly above the 10% benchmark — add "
            f"+{math.ceil(units * 0.15)} WhatsApp catalog orders/mo."
        )
    else:
        quota = math.ceil(max(1, round(units / 30)) / max(1, workers))
        rent_advice = f"Healthy benchmark — assign {quota} units/day quota per worker."

    advice = [
        {
            "title": f"1. Sticker Anchor (₹{festival_mrp} → ₹{optimal_price})",
            "body": (
                "Offer a 15% welcome discount at checkout while pocketing the full "
                f"+₹{round(profit_per_unit)}/unit net."
            ),
        },
        {
            "title": f"2. 2-Pack Bundle (₹{bundle_price})",
            "body": (
                "The second item needs zero extra fixed rent, generating "
                f"+₹{bundle_profit} net profit per bill."
            ),
        },
        {
            "title": f"3. Rent-to-Revenue Ratio: {rent_ratio}%",
            "body": rent_advice,
        },
    ]

    return {
        "category": category,
        "investment": round(investment, 2),
        "rent": round(rent, 2),
        "workers": workers,
        "wage_per_worker": round(wage_per_worker, 2),
        "total_wages": round(total_wages, 2),
        "overheads": round(overheads, 2),
        "total_fixed": round(total_fixed, 2),
        "fixed_per_unit": round(fixed_per_unit, 2),
        "unit_cost": round(unit_cost, 2),
        "monthly_units": units,
        "daily_units": max(1, round(units / 30)),
        "target_profit": round(target_profit, 2),
        "profit_per_unit": round(profit_per_unit, 2),
        "break_even_price": break_even_price,
        "optimal_price": optimal_price,
        "festival_mrp": festival_mrp,
        "monthly_revenue": round(monthly_revenue, 2),
        "gross_margin_pct": gross_margin_pct,
        "markup_pct": markup_pct,
        "break_even_units": break_even_units,
        "break_even_daily": break_even_daily,
        "payback_months": payback_months,
        "annual_roi_pct": annual_roi_pct,
        "rent_ratio_pct": rent_ratio,
        "bundle_2_price": bundle_price,
        "bundle_2_profit": bundle_profit,
        "viability": viability,
        "waterfall": {
            "cost": {"value": round(unit_cost, 2), "pct": p_cost},
            "wages": {"value": round(total_wages / units, 2), "pct": p_wage},
            "rent": {"value": round(rent / units, 2), "pct": p_rent},
            "overheads": {"value": round(overheads / units, 2), "pct": p_over},
            "profit": {"value": round(profit_per_unit, 2), "pct": p_profit},
        },
        "capital_split": {
            "stock": round(investment * 0.40, 2),
            "setup": round(investment * 0.35, 2),
            "runway": round(investment * 0.25, 2),
        },
        "advice": advice,
        "disclaimer": (
            "Advisory Notice: Financial projections and AI insights are algorithmic "
            "estimates for planning purposes, not guaranteed financial advice."
        ),
    }


def scheme_match_score(annualized_revenue: float, has_debt: bool, category: str) -> int:
    """Deterministic scheme relevance score (70-99), used for ordering."""
    score = 88.0
    if annualized_revenue >= 4_000_000:
        score += 6
    elif annualized_revenue >= 1_000_000:
        score += 3
    if has_debt and category == "working-capital":
        score += 4
    if not has_debt and category == "subsidy":
        score += 2
    return int(min(99, max(70, round(score))))


# --------------------------------------------------------------------------- #
# Inventory & CRM helpers
# --------------------------------------------------------------------------- #
def suggest_discount(days_unsold: int) -> int:
    """Festive clearance discount tied to how long stock has been sitting."""
    if days_unsold >= 60:
        return 25
    if days_unsold >= 45:
        return 20
    if days_unsold >= 35:
        return 15
    return 0


def velocity_label(days_unsold: int) -> str:
    if days_unsold >= 60:
        return "Dead Stock Alert"
    if days_unsold >= 35:
        return "Slow Festival Stock"
    return "Fast Moving"


def stock_turnover(projected_revenue: float, stock_value: float, factor: float = 2.8) -> float:
    """Monthly stock-turnover heuristic used on the Overview pace strip.

    Returns 0.0 instead of dividing by zero when there is no stock on hand.
    """
    if stock_value <= 0:
        return 0.0
    return round(max(0.0, projected_revenue) / stock_value * factor, 1)


def customer_tier(visits: int) -> str:
    if visits >= 8:
        return "Platinum VIP"
    if visits >= 5:
        return "Gold Member"
    if visits >= 2:
        return "Regular Loyal"
    return "New Verified Buyer"
