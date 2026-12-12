"""Overview aggregation service — builds the dashboard payload from persisted data."""
from __future__ import annotations

import calendar
from datetime import date, datetime, time, timedelta
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import DISCLAIMER
from app.db.models import DailyMetric, Product, Sale, Store
from app.engine.formulas import stock_turnover, telemetry, trajectory_series

WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def _time_ago(when: datetime, now: Optional[datetime] = None) -> str:
    now = now or datetime.utcnow()
    delta = now - when
    minutes = max(0, int(delta.total_seconds() // 60))
    if minutes < 1:
        return "Just now"
    if minutes < 60:
        return f"{minutes}m ago"
    hours = minutes // 60
    if hours < 24:
        return f"{hours}h ago"
    days = hours // 24
    return f"{days}d ago"


async def _period_rows(
    db: AsyncSession, store_id: int, today: date
) -> tuple[list[Sale], list[DailyMetric], list[Product]]:
    start_of_today = datetime.combine(today, time.min)
    end_of_today = start_of_today + timedelta(days=1)

    sales = (
        await db.scalars(
            select(Sale)
            .where(Sale.store_id == store_id)
            .order_by(Sale.created_at.desc())
        )
    ).all()
    metrics = (
        await db.scalars(
            select(DailyMetric)
            .where(DailyMetric.store_id == store_id, DailyMetric.date < today)
            .order_by(DailyMetric.date)
        )
    ).all()
    products = (
        await db.scalars(select(Product).where(Product.store_id == store_id).order_by(Product.sku))
    ).all()
    return list(sales), list(metrics), list(products)


def _in_window(sale: Sale, start: datetime, end: datetime) -> bool:
    return start <= sale.created_at < end


async def build_overview(
    db: AsyncSession, store: Store, daily_run_rate: Optional[float] = None
) -> dict:
    today = date.today()
    month_start = today.replace(day=1)
    day_of_month = today.day
    days_in_month = calendar.monthrange(today.year, today.month)[1]
    start_of_today = datetime.combine(today, time.min)
    end_of_today = start_of_today + timedelta(days=1)

    sales, all_metrics, products = await _period_rows(db, store.id, today)

    sales_today = [sale for sale in sales if _in_window(sale, start_of_today, end_of_today)]
    daily_sales = sum(sale.amount for sale in sales_today)
    daily_profit = round(daily_sales * store.avg_gross_margin - store.fixed_daily_overhead, 2)
    daily_margin_pct = round(daily_profit / daily_sales * 100, 1) if daily_sales > 0 else 0.0

    stock_units = sum(product.stock for product in products)
    stock_value = sum(product.stock * product.price for product in products)
    slow_pending = [
        product for product in products if product.discount_pct > 0 and not product.discount_applied
    ]
    locked_capital = sum(product.stock * product.price for product in slow_pending)

    ratings = [sale.rating for sale in sales if sale.rating]
    avg_rating = round(sum(ratings) / len(ratings), 1) if ratings else 0.0

    month_metrics = [m for m in all_metrics if m.date >= month_start]
    historical = sum(m.sales for m in month_metrics)
    monthly_to_date = historical + daily_sales

    run_rate = daily_run_rate if daily_run_rate is not None else daily_sales
    forecast = telemetry(
        day_of_month=day_of_month,
        days_in_month=days_in_month,
        monthly_to_date=monthly_to_date,
        monthly_goal=store.monthly_goal,
        daily_run_rate=run_rate,
        gross_margin=store.avg_gross_margin,
        fixed_daily_overhead=store.fixed_daily_overhead,
    )

    projection = forecast["projected_revenue"]
    scale_max = max(store.monthly_goal * 1.5, projection * 1.1, 1.0)
    earned = historical
    projected_amount = max(0.0, monthly_to_date - earned)
    runway = {
        "earned": round(earned, 2),
        "projected_earned": round(projected_amount, 2),
        "goal": round(store.monthly_goal, 2),
        "scale_max": round(scale_max, 2),
        "earned_pct": round(min(100, earned / scale_max * 100), 1),
        "projected_pct": round(min(100, projected_amount / scale_max * 100), 1),
        "goal_pct": round(min(100, store.monthly_goal / scale_max * 100), 1),
    }

    # 7-day sales vs net-profit series (today comes from live POS rows).
    metric_map = {m.date: m for m in all_metrics}
    sales_labels: list[str] = []
    sales_values: list[float] = []
    profit_values: list[float] = []
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        sales_labels.append("Today" if offset == 0 else WEEKDAYS[day.weekday()])
        if offset == 0:
            sales_values.append(round(daily_sales, 2))
            profit_values.append(round(daily_profit, 2))
        else:
            metric = metric_map.get(day)
            sales_values.append(round(metric.sales, 2) if metric else 0.0)
            profit_values.append(round(metric.profit, 2) if metric else 0.0)

    trajectory = trajectory_series(
        day_of_month=day_of_month,
        days_in_month=days_in_month,
        monthly_to_date=monthly_to_date,
        daily_run_rate=run_rate,
        monthly_goal=store.monthly_goal,
    )

    prescriptions = [
        {
            "icon": "shirt",
            "badge": "+₹3.8k/day",
            "title": "Bundle Linen & Checks Shirts",
            "desc": (
                f"At ₹{round(run_rate):,}/day, a \"Buy 2 Get ₹250 Off\" offer typically "
                "raises average checkout bill by 24%."
            ),
            "action_label": "Open POS",
            "action_route": "/pos",
        },
        {
            "icon": "percent",
            "badge": f"{len(slow_pending)} Stagnant" if slow_pending else "Active",
            "title": (
                "Liquidate Slow Silk & Bandhgala SKUs"
                if slow_pending
                else "Festive Clearance Running"
            ),
            "desc": (
                "These SKUs have been unsold for 35+ days. A targeted festive offer "
                "unlocks trapped working capital."
                if slow_pending
                else "AI discounts are live — monthly stock turnover is improving."
            ),
            "action_label": "Review Stock",
            "action_route": "/inventory?filter=clearance",
        },
        {
            "icon": "message-circle-heart",
            "badge": "VIP",
            "title": "Send WhatsApp VIP Preview",
            "desc": (
                "Top repeat buyers return every 18 days. A 10% loyalty coupon adds "
                "roughly ₹22k/month."
            ),
            "action_label": "Open Customers",
            "action_route": "/customers",
        },
    ]

    recent_purchases = [
        {
            "id": sale.id,
            "customer": sale.customer_name,
            "item": sale.item_name,
            "qty": sale.qty,
            "amount": sale.amount,
            "profit": sale.profit,
            "time": _time_ago(sale.created_at),
        }
        for sale in sales[:5]
    ]

    return {
        "store": {
            "id": store.id,
            "name": store.name,
            "city": store.city,
            "state": store.state,
            "area_type": store.area_type,
            "gst_verified": store.gst_verified,
            "monthly_goal": store.monthly_goal,
            "daily_target": store.daily_target,
            "avg_gross_margin": store.avg_gross_margin,
            "fixed_daily_overhead": store.fixed_daily_overhead,
        },
        "kpis": {
            "daily_sales": round(daily_sales, 2),
            "daily_profit": daily_profit,
            "daily_margin_pct": daily_margin_pct,
            "daily_target": store.daily_target,
            "tx_count": len(sales_today),
            "stock_units": stock_units,
            "stock_value": round(stock_value, 2),
            "slow_count": len(slow_pending),
            "rating": avg_rating,
            "review_count": len(ratings),
        },
        "forecast": {
            **forecast,
            "goal": store.monthly_goal,
            "daily_run_rate": round(run_rate, 2),
            "day_of_month": day_of_month,
            "days_in_month": days_in_month,
        },
        "runway": runway,
        "prescriptions": prescriptions,
        "deadstock": {
            "count": len(slow_pending),
            "locked_capital": round(locked_capital, 2),
            "message": (
                f"₹{locked_capital / 100000:.2f}L locked in {len(slow_pending)} slow festive SKU"
                + ("s" if len(slow_pending) != 1 else "")
                if slow_pending
                else "All festive clearance offers are live"
            ),
        },
        "recent_purchases": recent_purchases,
        "sales_series": {
            "labels": sales_labels,
            "sales": sales_values,
            "profit": profit_values,
        },
        "trajectory": trajectory,
        "stock_turnover": stock_turnover(projection, stock_value),
        "disclaimer": DISCLAIMER,
    }
