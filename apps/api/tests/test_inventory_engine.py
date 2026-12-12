"""Edge-case tests for the deterministic inventory/replenishment math."""
from app.engine.inventory import (
    days_of_cover,
    stock_status,
    suggested_reorder_qty,
    weighted_average_cost,
)


def test_stock_status_boundaries():
    assert stock_status(0, 5) == "out"
    assert stock_status(-3, 5) == "out"
    assert stock_status(1, 5) == "low"
    assert stock_status(5, 5) == "low"  # reorder threshold is inclusive
    assert stock_status(6, 5) == "healthy"
    assert stock_status(3, 0) == "healthy"


def test_days_of_cover_handles_zero_demand():
    assert days_of_cover(40, 2) == 20.0
    assert days_of_cover(0, 2) == 0.0
    assert days_of_cover(40, 0) is None
    assert days_of_cover(40, -1) is None
    assert days_of_cover(-5, 2) == 0.0


def test_suggested_reorder_uses_higher_of_floor_and_demand():
    # No demand: refill only to the reorder floor.
    assert suggested_reorder_qty(stock=3, reorder_level=10, avg_daily_sold=0) == 7
    # Demand target (2/day * 21 days = 42) beats the floor.
    assert suggested_reorder_qty(stock=10, reorder_level=10, avg_daily_sold=2) == 32
    # Healthy stock already covers demand.
    assert suggested_reorder_qty(stock=100, reorder_level=10, avg_daily_sold=2) == 0
    # Never negative, never fractional.
    assert suggested_reorder_qty(stock=0, reorder_level=0, avg_daily_sold=0.1) == 3
    assert suggested_reorder_qty(stock=-4, reorder_level=5, avg_daily_sold=0) == 5


def test_weighted_average_cost_edge_cases():
    assert weighted_average_cost(10, 100, 10, 200) == 150.0
    assert weighted_average_cost(0, 0, 5, 250) == 250.0
    assert weighted_average_cost(0, 0, 0, 0) == 0.0
    assert weighted_average_cost(-5, 100, 5, 100) == 100.0
    # Decays toward the new cost as older stock is received.
    assert weighted_average_cost(90, 100, 10, 200) == 110.0
