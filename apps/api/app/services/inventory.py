"""Inventory read-model: joins products with sales aggregates and replenishment math."""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Iterable, Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Product, Sale
from app.engine.inventory import (
    days_of_cover,
    stock_status,
    suggested_reorder_qty,
)

PERIOD_DAYS = 30


async def _sales_aggregate(
    db: AsyncSession, store_id: int, since: Optional[datetime] = None
) -> dict[int, tuple[int, float, float]]:
    """product_id -> (units, revenue, profit), optionally scoped to a date window."""
    stmt = (
        select(
            Sale.product_id,
            func.coalesce(func.sum(Sale.qty), 0),
            func.coalesce(func.sum(Sale.amount), 0.0),
            func.coalesce(func.sum(Sale.profit), 0.0),
        )
        .where(Sale.store_id == store_id, Sale.product_id.is_not(None))
        .group_by(Sale.product_id)
    )
    if since is not None:
        stmt = stmt.where(Sale.created_at >= since)
    rows = await db.execute(stmt)
    return {
        int(product_id): (int(units or 0), float(revenue or 0.0), float(profit or 0.0))
        for product_id, units, revenue, profit in rows
    }


async def sales_maps(
    db: AsyncSession, store_id: int, period_days: int = PERIOD_DAYS
) -> tuple[dict[int, tuple[int, float, float]], dict[int, tuple[int, float, float]]]:
    """Return (lifetime, recent) sales aggregates keyed by product id."""
    cutoff = datetime.utcnow() - timedelta(days=period_days)
    lifetime = await _sales_aggregate(db, store_id)
    recent = await _sales_aggregate(db, store_id, since=cutoff)
    return lifetime, recent


def product_payload(
    product: Product,
    lifetime: dict[int, tuple[int, float, float]],
    recent: dict[int, tuple[int, float, float]],
    period_days: int = PERIOD_DAYS,
) -> dict:
    sold_total = lifetime.get(product.id, (0, 0.0, 0.0))[0]
    recent_units, recent_revenue, recent_profit = recent.get(
        product.id, (0, 0.0, 0.0)
    )
    avg_daily = round(recent_units / period_days, 2) if period_days > 0 else 0.0
    return {
        "id": product.id,
        "sku": product.sku,
        "name": product.name,
        "category": product.category,
        "stock": product.stock,
        "cost": product.cost,
        "price": product.price,
        "days_unsold": product.days_unsold,
        "velocity": product.velocity,
        "discount_pct": product.discount_pct,
        "discount_applied": product.discount_applied,
        "reorder_level": product.reorder_level,
        "supplier": product.supplier,
        "is_active": product.is_active,
        "sold_units": sold_total,
        "sold_units_30d": recent_units,
        "revenue_30d": round(recent_revenue, 2),
        "profit_30d": round(recent_profit, 2),
        "avg_daily_sold": avg_daily,
        "days_cover": days_of_cover(product.stock, avg_daily),
        "suggested_reorder": suggested_reorder_qty(
            product.stock, product.reorder_level, avg_daily
        ),
        "stock_status": stock_status(product.stock, product.reorder_level),
        "stock_value": round(product.cost * max(0, product.stock), 2),
    }


def build_payloads(
    products: Iterable[Product],
    lifetime: dict[int, tuple[int, float, float]],
    recent: dict[int, tuple[int, float, float]],
    period_days: int = PERIOD_DAYS,
) -> list[dict]:
    return [product_payload(p, lifetime, recent, period_days) for p in products]
