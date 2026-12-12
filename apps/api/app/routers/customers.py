from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import get_db
from app.db.models import Customer, Sale, Store
from app.deps import get_current_store
from app.schemas import CustomerOut
from app.services.overview import build_overview

router = APIRouter(prefix="/api/v1/customers", tags=["customers"])


@router.get("", response_model=list[CustomerOut])
async def list_customers(
    q: Optional[str] = Query(default=None),
    tier: str = Query(default="all"),
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> list[Customer]:
    customers = list(
        await db.scalars(
            select(Customer)
            .where(Customer.store_id == store.id)
            .order_by(Customer.visits.desc(), Customer.total_spend.desc())
        )
    )
    if q:
        needle = q.strip().lower()
        customers = [
            customer
            for customer in customers
            if needle in customer.name.lower()
            or needle in customer.phone.lower()
            or needle in customer.last_item.lower()
        ]
    if tier and tier != "all":
        if tier == "Regular":
            customers = [
                customer
                for customer in customers
                if "Platinum" not in customer.tier and "Gold" not in customer.tier
            ]
        else:
            customers = [customer for customer in customers if customer.tier == tier]
    return customers


@router.get("/sentiment")
async def sentiment(
    store: Store = Depends(get_current_store), db: AsyncSession = Depends(get_db)
) -> dict:
    overview = await build_overview(db, store)
    sales = list(
        await db.scalars(
            select(Sale)
            .where(Sale.store_id == store.id)
            .order_by(Sale.created_at.desc())
            .limit(12)
        )
    )
    reviews = [
        {
            "customer": sale.customer_name,
            "rating": sale.rating,
            "item": sale.item_name,
            "source": sale.source,
        }
        for sale in sales
    ]
    return {
        "rating": overview["kpis"]["rating"],
        "total_reviews": overview["kpis"]["review_count"],
        "reviews": reviews,
    }


@router.post("/{customer_id}/offer")
async def send_offer(
    customer_id: int,
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> dict:
    customer = await db.scalar(
        select(Customer).where(Customer.id == customer_id, Customer.store_id == store.id)
    )
    if customer is None:
        raise HTTPException(status_code=404, detail="Customer not found.")
    return {
        "sent": True,
        "message": f"Sent a 15% WhatsApp VIP offer to {customer.name} ({customer.phone}).",
        "customer_id": customer.id,
    }
