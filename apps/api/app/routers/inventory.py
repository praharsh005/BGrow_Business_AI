from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import get_db
from app.db.models import Product, Store
from app.deps import get_current_store
from app.schemas import ProductOut

router = APIRouter(prefix="/api/v1/inventory", tags=["inventory"])


@router.get("", response_model=list[ProductOut])
async def list_inventory(
    q: Optional[str] = Query(default=None),
    filter: str = Query(default="all", pattern="^(all|clearance)$"),
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> list[Product]:
    products = list(
        await db.scalars(
            select(Product).where(Product.store_id == store.id).order_by(Product.sku)
        )
    )
    if filter == "clearance":
        products = [p for p in products if p.discount_pct > 0]
    if q:
        needle = q.strip().lower()
        products = [
            p
            for p in products
            if needle in p.name.lower()
            or needle in p.sku.lower()
            or needle in p.category.lower()
        ]
    return products


@router.post("/{product_id}/discount", response_model=ProductOut)
async def apply_discount(
    product_id: int,
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> Product:
    product = await db.scalar(
        select(Product).where(Product.id == product_id, Product.store_id == store.id)
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found.")
    if product.discount_pct <= 0:
        raise HTTPException(status_code=409, detail="No discount is recommended for this SKU.")
    if product.discount_applied:
        return product

    product.price = round(product.price * (1 - product.discount_pct / 100))
    product.discount_applied = True
    product.velocity = "Promo Active"
    product.days_unsold = 1
    await db.commit()
    await db.refresh(product)
    return product


@router.post("/discount-all")
async def apply_all_discounts(
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> dict:
    products = list(
        await db.scalars(select(Product).where(Product.store_id == store.id))
    )
    applied: list[str] = []
    for product in products:
        if product.discount_pct > 0 and not product.discount_applied:
            product.price = round(product.price * (1 - product.discount_pct / 100))
            product.discount_applied = True
            product.velocity = "Promo Active"
            product.days_unsold = 1
            applied.append(product.name)

    await db.commit()
    return {
        "applied_count": len(applied),
        "applied": applied,
        "message": (
            f"Activated {len(applied)} festive discount(s)."
            if applied
            else "All AI festival discounts are already active."
        ),
    }
