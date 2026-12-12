"""Deterministic replenishment math — stock cover, status and reorder quantity.

Kept in the engine (not the router) so the same rules are unit-tested with edge
cases and can be reused by notifications or exports. All functions are pure.
"""
from __future__ import annotations

import math
from typing import Optional

LOW = "low"
OUT = "out"
HEALTHY = "healthy"


def stock_status(stock: int, reorder_level: int) -> str:
    """Classify on-hand stock against the merchant's reorder threshold.

    ``stock <= 0`` is OUT, ``stock <= reorder_level`` is LOW, otherwise HEALTHY.
    Negative stock (data error) is treated as OUT rather than blowing up.
    """
    on_hand = max(0, int(stock))
    threshold = max(0, int(reorder_level))
    if on_hand <= 0:
        return OUT
    if on_hand <= threshold:
        return LOW
    return HEALTHY


def days_of_cover(stock: int, avg_daily_sold: float) -> Optional[float]:
    """How many days the current stock lasts at the recent sales rate.

    Returns ``None`` when there is no measurable demand (avoids division by zero
    and an infinite cover that would look like a real number to the UI).
    """
    rate = max(0.0, float(avg_daily_sold))
    if rate <= 0:
        return None
    return round(max(0, int(stock)) / rate, 1)


def suggested_reorder_qty(
    stock: int,
    reorder_level: int,
    avg_daily_sold: float,
    cover_days: int = 21,
) -> int:
    """Units to buy so stock covers ``cover_days`` of demand (or the reorder floor).

    Target = max(reorder_level, ceil(avg_daily_sold * cover_days)). The result is
    never negative, so healthy SKUs return 0.
    """
    on_hand = max(0, int(stock))
    floor = max(0, int(reorder_level))
    demand_target = math.ceil(max(0.0, float(avg_daily_sold)) * max(1, int(cover_days)))
    target = max(floor, demand_target)
    return max(0, int(target - on_hand))


def weighted_average_cost(
    current_stock: int,
    current_cost: float,
    received_qty: int,
    received_cost: float,
) -> float:
    """Moving-average unit cost after a stock receipt.

    Guards the empty-stock case (weighted average would divide by zero) and clamps
    negatives so a bad import can never produce a negative inventory value.
    """
    stock = max(0, int(current_stock))
    qty = max(0, int(received_qty))
    total_units = stock + qty
    if total_units <= 0:
        return round(max(0.0, float(received_cost)), 2)
    value = stock * max(0.0, float(current_cost)) + qty * max(0.0, float(received_cost))
    return round(value / total_units, 2)
