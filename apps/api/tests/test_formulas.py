import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.engine.formulas import (
    break_even_sales,
    working_capital_runway,
    capital_structuring_benchmark,
    payback_period,
)


def test_break_even_sales_normal():
    result = break_even_sales(fixed_expenses=50000, gross_margin_percent=40)
    assert result.value == 125000
    assert result.note is None


def test_break_even_sales_zero_margin_is_flagged_not_crashed():
    result = break_even_sales(fixed_expenses=50000, gross_margin_percent=0)
    assert result.value is None
    assert result.note is not None


def test_break_even_sales_negative_margin_is_flagged():
    result = break_even_sales(fixed_expenses=50000, gross_margin_percent=-5)
    assert result.value is None
    assert result.note is not None


def test_working_capital_runway_normal():
    result = working_capital_runway(working_capital_reserve=90000, monthly_expenses=30000)
    assert result.value == 3
    assert result.note is None


def test_working_capital_runway_zero_expenses_is_flagged_not_crashed():
    result = working_capital_runway(working_capital_reserve=90000, monthly_expenses=0)
    assert result.value is None
    assert result.note is not None


def test_capital_structuring_benchmark_split():
    allocation = capital_structuring_benchmark(available_capital=100000)
    assert allocation["capex_allocation"] == 50000
    assert allocation["working_capital_allocation"] == 35000
    assert allocation["contingency_allocation"] == 15000


def test_payback_period_normal():
    result = payback_period(capital=200000, monthly_net_profit=20000)
    assert result.value == 10
    assert result.note is None


def test_payback_period_zero_profit_is_flagged_not_infinite():
    result = payback_period(capital=200000, monthly_net_profit=0)
    assert result.value is None
    assert result.note is not None


def test_payback_period_negative_profit_is_flagged():
    result = payback_period(capital=200000, monthly_net_profit=-500)
    assert result.value is None
    assert result.note is not None
