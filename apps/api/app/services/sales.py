"""Shared sale-recording service — the atomic POS/import workflow."""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Customer, DailyMetric, Product, Sale, StockMovement, Store
from app.engine.formulas import customer_tier


class StockError(ValueError):
    pass


async def record_sale(
    db: AsyncSession,
    store: Store,
    *,
    customer_name: str,
    customer_phone: str,
    product: Product,
    qty: int,
    rating: int = 5,
    source: str = "BGrow POS",
    payment_mode: str = "UPI / QR",
    amount_override: Optional[float] = None,
    when: Optional[datetime] = None,
) -> Sale:
    qty = max(1, int(qty))
    if product.stock < qty:
        raise StockError(
            f"Only {product.stock} unit(s) of {product.name} left in stock."
        )

    total = float(amount_override) if amount_override is not None else product.price * qty
    total = round(max(0.0, total), 2)
    profit = round(total - product.cost * qty, 2)

    product.stock = max(0, product.stock - qty)

    sale_when = when or datetime.utcnow()

    stmt = select(Customer).where(Customer.store_id == store.id)
    if customer_phone:
        stmt = stmt.where(Customer.phone == customer_phone)
    else:
        stmt = stmt.where(Customer.name == customer_name)
    customer = await db.scalar(stmt.limit(1))

    if customer is None:
        customer = Customer(
            store_id=store.id,
            name=customer_name,
            phone=customer_phone,
            visits=1,
            total_spend=total,
            last_item=product.name,
            tier=customer_tier(1),
            rating=rating,
        )
        db.add(customer)
        await db.flush()
    else:
        customer.visits += 1
        customer.total_spend = round(customer.total_spend + total, 2)
        customer.last_item = product.name
        customer.rating = rating
        customer.tier = customer_tier(customer.visits)

    sale = Sale(
        store_id=store.id,
        customer_id=customer.id,
        product_id=product.id,
        customer_name=customer_name,
        customer_phone=customer_phone,
        item_name=product.name,
        qty=qty,
        amount=total,
        profit=profit,
        rating=rating,
        source=source,
        payment_mode=payment_mode,
        created_at=sale_when,
    )
    db.add(sale)
    await db.flush()

    db.add(
        StockMovement(
            store_id=store.id,
            product_id=product.id,
            kind="sale",
            qty=-qty,
            unit_cost=round(product.cost, 2),
            note=f"Sold to {customer_name}",
            reference=f"sale:{sale.id}",
            created_at=sale_when,
        )
    )

    metric = await db.scalar(
        select(DailyMetric).where(
            DailyMetric.store_id == store.id, DailyMetric.date == sale_when.date()
        )
    )
    if metric is None:
        metric = DailyMetric(
            store_id=store.id, date=sale_when.date(), sales=0, profit=0, tx_count=0
        )
        db.add(metric)
    metric.sales = round(metric.sales + total, 2)
    metric.profit = round(metric.profit + profit, 2)
    metric.tx_count += 1

    return sale
