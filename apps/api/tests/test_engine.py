"""Deterministic engine tests — every formula and its documented edge cases."""
import math

from app.engine.formulas import (
    capital_structure,
    capital_structuring_benchmark,
    customer_tier,
    debt_service_coverage_ratio,
    health_score,
    new_venture_pricing,
    payback_period,
    project_months,
    refinance_savings,
    scheme_match_score,
    stock_turnover,
    suggest_discount,
    telemetry,
    trajectory_series,
    velocity_label,
)


def test_new_venture_pricing_matches_design_numbers():
    result = new_venture_pricing(
        category="Retail Apparel & Ethnic Boutique",
        investment=850000,
        rent=28000,
        workers=3,
        wage_per_worker=14000,
        overheads=12000,
        unit_cost=550,
        monthly_units=420,
        target_profit=65000,
    )
    assert result["total_fixed"] == 82000
    assert result["break_even_price"] == 746
    assert result["optimal_price"] == 900
    assert result["festival_mrp"] == 1059
    assert result["break_even_units"] == 235
    assert result["payback_months"] == 13.1
    assert result["annual_roi_pct"] == 91.8
    assert result["gross_margin_pct"] == 38.9
    assert result["viability"] == "STRONG VIABILITY"
    assert len(result["advice"]) == 3
    assert set(result["waterfall"].keys()) == {"cost", "wages", "rent", "overheads", "profit"}


def test_new_venture_pricing_guards_zero_units():
    result = new_venture_pricing(
        category="Kirana",
        investment=0,
        rent=0,
        workers=0,
        wage_per_worker=0,
        overheads=0,
        unit_cost=100,
        monthly_units=1,
        target_profit=0,
    )
    assert result["optimal_price"] >= 100
    assert result["payback_months"] is None
    assert math.isfinite(result["monthly_revenue"])


def test_health_score_matches_design_and_clamps():
    assert health_score(19, 28, 31.4) == 85
    assert health_score(0, 100, 1000) == 98
    assert health_score(50, 0, -1000) == 52


def test_capital_structure_splits_revenue():
    result = capital_structure(100000)
    assert result["restock"] == 52000
    assert result["fixed_operations"] == 18000
    assert result["debt_and_tax"] == 12000
    assert result["retained_profit"] == 18000
    assert sum(item["pct"] for item in result["items"]) == 100


def test_refinance_savings():
    result = refinance_savings(450000, 18.5)
    assert result["annual_savings"] == 41850
    assert result["monthly_savings"] == 3487.5
    assert refinance_savings(0, 18.5)["annual_savings"] == 0
    assert refinance_savings(100000, 5)["annual_savings"] == 0  # never a negative saving


def test_suggest_discount_thresholds():
    assert suggest_discount(34) == 0
    assert suggest_discount(35) == 15
    assert suggest_discount(44) == 15
    assert suggest_discount(45) == 20
    assert suggest_discount(59) == 20
    assert suggest_discount(60) == 25
    assert suggest_discount(64) == 25


def test_velocity_and_tier_labels():
    assert velocity_label(10) == "Fast Moving"
    assert velocity_label(42) == "Slow Festival Stock"
    assert velocity_label(64) == "Dead Stock Alert"
    assert customer_tier(1) == "New Verified Buyer"
    assert customer_tier(3) == "Regular Loyal"
    assert customer_tier(6) == "Gold Member"
    assert customer_tier(11) == "Platinum VIP"


def test_stock_turnover_guards_zero_stock():
    assert stock_turnover(800000, 100000) == 22.4
    assert stock_turnover(800000, 0) == 0.0
    assert stock_turnover(-5000, 100000) == 0.0


def test_telemetry_normal_case():
    result = telemetry(
        day_of_month=18,
        days_in_month=30,
        monthly_to_date=445000,
        monthly_goal=750000,
        daily_run_rate=28450,
        gross_margin=0.403,
        fixed_daily_overhead=1800,
    )
    assert result["projected_revenue"] == 786400
    assert result["status"] == "ON TRACK"
    assert result["goal_cross_day"] == 29
    assert result["remaining_days"] == 12


def test_telemetry_zero_run_rate_is_flagged_not_crashed():
    result = telemetry(18, 30, 100000, 750000, 0, 0.403, 1800)
    assert result["projected_revenue"] == 100000
    assert result["goal_cross_day"] is None
    # Monthly overheads of 54,000 exceed the 40,300 gross profit at zero run-rate.
    assert result["status"] == "LOSS RISK"
    assert math.isfinite(result["projected_profit"])


def test_telemetry_zero_goal_does_not_divide_by_zero():
    result = telemetry(10, 30, 50000, 0, 0, 0.4, 0)
    assert result["pace_pct"] == 0.0
    assert result["status"] == "ON TRACK"


def test_telemetry_negative_profit_is_loss_risk():
    result = telemetry(10, 30, 1000, 500000, 100, 0.1, 5000)
    assert result["status"] == "LOSS RISK"
    assert result["projected_profit"] < 0


def test_trajectory_series_shape():
    result = trajectory_series(18, 30, 445000, 28450, 750000)
    assert len(result["labels"]) == 8
    assert len(result["actual"]) == 8
    assert len(result["projected"]) == 8
    assert result["actual"][0] is not None
    assert result["actual"][-1] is None
    assert result["projected"][-1] is not None
    assert result["goal"][0] == 750000


def test_dscr_and_projection_helpers():
    assert debt_service_coverage_ratio(100000, 50000)["value"] == 2.0
    assert debt_service_coverage_ratio(100000, 0)["value"] is None
    series = project_months(100000, 10, 36)
    assert len(series) == 36
    assert series[0] == 100000
    assert series[-1] == round(100000 * (1.1**35), 2)
    assert project_months(100000, 10, 0) == []


def test_scheme_match_score_is_bounded():
    assert 70 <= scheme_match_score(0, False, "subsidy") <= 99
    assert 70 <= scheme_match_score(50_000_000, True, "working-capital") <= 99


def test_legacy_formulas_still_behave():
    assert payback_period(100000, 0).value is None
    alloc = capital_structuring_benchmark(100000)
    assert alloc["capex_allocation"] + alloc["working_capital_allocation"] + alloc["contingency_allocation"] == 100000
