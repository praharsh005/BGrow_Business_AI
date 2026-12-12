"""Inventory management: products, stock receipts, movement ledger and alerts.

Stock is only ever mutated through this router (opening stock, receipts,
adjustments) or the POS sale service, and every mutation appends a
``StockMovement`` row so on-hand quantity is auditable.
"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import get_db
from app.db.models import Product, Sale, StockMovement, Store
from app.deps import get_current_store
from app.engine.inventory import weighted_average_cost
from app.schemas import (
    ProductCreate,
    ProductOut,
    ProductUpdate,
    StockMovementOut,
    StockReceive,
)
from app.services.inventory import build_payloads, product_payload, sales_maps

router = APIRouter(prefix="/api/v1/inventory", tags=["inventory"])


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
async def _find_product(db: AsyncSession, store: Store, product_id: int) -> Product:
    product = await db.scalar(
        select(Product).where(Product.id == product_id, Product.store_id == store.id)
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found.")
    return product


async def _next_sku(db: AsyncSession, store_id: int) -> str:
    """Generate the first free ``SKU-###`` code, starting at 101."""
    existing = set(
        (await db.scalars(select(Product.sku).where(Product.store_id == store_id))).all()
    )
    candidate = 101
    while f"SKU-{candidate}" in existing:
        candidate += 1
    return f"SKU-{candidate}"


async def _sku_taken(
    db: AsyncSession, store_id: int, sku: str, exclude_id: Optional[int] = None
) -> bool:
    stmt = select(Product.id).where(
        Product.store_id == store_id, func.lower(Product.sku) == sku.lower()
    )
    if exclude_id is not None:
        stmt = stmt.where(Product.id != exclude_id)
    return await db.scalar(stmt.limit(1)) is not None


# --------------------------------------------------------------------------- #
# Read
# --------------------------------------------------------------------------- #
@router.get("", response_model=list[ProductOut])
async def list_inventory(
    q: Optional[str] = Query(default=None),
    filter: str = Query(default="all", pattern="^(all|clearance|low|out|archived)$"),
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    query = select(Product).where(Product.store_id == store.id)
    if filter == "archived":
        query = query.where(Product.is_active.is_(False))
    else:
        query = query.where(Product.is_active.is_(True))
    products = list((await db.scalars(query.order_by(Product.sku))).all())

    lifetime, recent = await sales_maps(db, store.id)
    payloads = build_payloads(products, lifetime, recent)

    if filter == "clearance":
        payloads = [p for p in payloads if p["discount_pct"] > 0]
    elif filter == "low":
        payloads = [p for p in payloads if p["stock_status"] == "low"]
    elif filter == "out":
        payloads = [p for p in payloads if p["stock_status"] == "out"]

    if q:
        needle = q.strip().lower()
        payloads = [
            p
            for p in payloads
            if needle in p["name"].lower()
            or needle in p["sku"].lower()
            or needle in p["category"].lower()
            or needle in p["supplier"].lower()
        ]
    return payloads


@router.get("/alerts")
async def stock_alerts(
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Replenishment feed: out-of-stock first, then low stock with suggested qty."""
    products = list(
        (
            await db.scalars(
                select(Product)
                .where(Product.store_id == store.id, Product.is_active.is_(True))
                .order_by(Product.stock, Product.sku)
            )
        ).all()
    )
    lifetime, recent = await sales_maps(db, store.id)
    payloads = build_payloads(products, lifetime, recent)
    out = [p for p in payloads if p["stock_status"] == "out"]
    low = [p for p in payloads if p["stock_status"] == "low"]
    alerts = sorted(out + low, key=lambda p: (p["stock_status"] != "out", p["stock"]))
    restock_value = round(
        sum(p["suggested_reorder"] * p["cost"] for p in alerts), 2
    )
    return {
        "count": len(alerts),
        "out_of_stock_count": len(out),
        "low_stock_count": len(low),
        "restock_value": restock_value,
        "alert_products": alerts,
    }


@router.get("/{product_id}/movements", response_model=list[StockMovementOut])
async def product_movements(
    product_id: int,
    limit: int = Query(default=50, ge=1, le=200),
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> list[StockMovement]:
    await _find_product(db, store, product_id)
    rows = await db.scalars(
        select(StockMovement)
        .where(
            StockMovement.product_id == product_id,
            StockMovement.store_id == store.id,
        )
        .order_by(StockMovement.created_at.desc(), StockMovement.id.desc())
        .limit(limit)
    )
    return list(rows.all())


# --------------------------------------------------------------------------- #
# Create / edit / archive
# --------------------------------------------------------------------------- #
@router.post("", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
async def create_product(
    payload: ProductCreate,
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> dict:
    sku = payload.sku or await _next_sku(db, store.id)
    if await _sku_taken(db, store.id, sku):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"SKU '{sku}' already exists in this store.",
        )

    product = Product(
        store_id=store.id,
        sku=sku,
        name=payload.name,
        category=payload.category or "General",
        stock=payload.stock,
        cost=payload.cost,
        price=payload.price,
        reorder_level=payload.reorder_level,
        supplier=payload.supplier,
    )
    db.add(product)
    await db.flush()

    if payload.stock > 0:
        db.add(
            StockMovement(
                store_id=store.id,
                product_id=product.id,
                kind="opening",
                qty=payload.stock,
                unit_cost=payload.cost,
                note="Opening stock",
                reference="product-create",
            )
        )

    await db.commit()
    await db.refresh(product)
    lifetime, recent = await sales_maps(db, store.id)
    return product_payload(product, lifetime, recent)


@router.put("/{product_id}", response_model=ProductOut)
async def update_product(
    product_id: int,
    payload: ProductUpdate,
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> dict:
    product = await _find_product(db, store, product_id)

    if payload.sku is not None and payload.sku:
        if payload.sku.lower() != product.sku.lower() and await _sku_taken(
            db, store.id, payload.sku, exclude_id=product.id
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"SKU '{payload.sku}' already exists in this store.",
            )
        product.sku = payload.sku

    if payload.name is not None:
        product.name = payload.name
    if payload.category is not None:
        product.category = payload.category or "General"
    if payload.cost is not None:
        product.cost = payload.cost
    if payload.price is not None:
        product.price = payload.price
    if payload.reorder_level is not None:
        product.reorder_level = payload.reorder_level
    if payload.supplier is not None:
        product.supplier = payload.supplier

    await db.commit()
    await db.refresh(product)
    lifetime, recent = await sales_maps(db, store.id)
    return product_payload(product, lifetime, recent)


@router.delete("/{product_id}")
async def delete_product(
    product_id: int,
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Hard-delete an unsold SKU; archive one that already has sales history."""
    product = await _find_product(db, store, product_id)
    sold = await db.scalar(
        select(func.count(Sale.id)).where(
            Sale.store_id == store.id, Sale.product_id == product_id
        )
    )
    if sold:
        product.is_active = False
        db.add(
            StockMovement(
                store_id=store.id,
                product_id=product.id,
                kind="archive",
                qty=0,
                unit_cost=product.cost,
                note="Product archived (sales history preserved)",
                reference="product-archive",
            )
        )
        await db.commit()
        return {
            "deleted": False,
            "archived": True,
            "message": "Product archived. Sales history is preserved.",
        }

    await db.execute(
        delete(StockMovement).where(
            StockMovement.product_id == product.id,
            StockMovement.store_id == store.id,
        )
    )
    await db.execute(
        delete(Product).where(Product.id == product.id, Product.store_id == store.id)
    )
    await db.commit()
    return {"deleted": True, "archived": False, "message": "Product deleted."}


# --------------------------------------------------------------------------- #
# Stock intake / adjustment
# --------------------------------------------------------------------------- #
@router.post(
    "/{product_id}/stock",
    response_model=StockMovementOut,
    status_code=status.HTTP_201_CREATED,
)
async def receive_stock(
    product_id: int,
    payload: StockReceive,
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> StockMovement:
    product = await _find_product(db, store, product_id)
    if not product.is_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Archived products cannot receive stock. Restore it first.",
        )

    new_stock = product.stock + payload.quantity
    if new_stock < 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Adjustment would leave {product.name} at {new_stock} units. "
                "Stock cannot go negative."
            ),
        )

    unit_cost = product.cost
    if payload.unit_cost is not None and payload.quantity > 0:
        unit_cost = weighted_average_cost(
            product.stock, product.cost, payload.quantity, payload.unit_cost
        )
        product.cost = unit_cost

    product.stock = new_stock
    if payload.supplier:
        product.supplier = payload.supplier

    movement = StockMovement(
        store_id=store.id,
        product_id=product.id,
        kind=payload.movement_type,
        qty=payload.quantity,
        unit_cost=round(unit_cost, 2),
        note=payload.note,
        reference="manual",
    )
    db.add(movement)
    await db.commit()
    await db.refresh(movement)
    return movement


# --------------------------------------------------------------------------- #
# Discounts (existing festival liquidation flow)
# --------------------------------------------------------------------------- #
@router.post("/{product_id}/discount", response_model=ProductOut)
async def apply_discount(
    product_id: int,
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> dict:
    product = await _find_product(db, store, product_id)
    if product.discount_pct <= 0:
        raise HTTPException(
            status_code=409, detail="No discount is recommended for this SKU."
        )
    if not product.discount_applied:
        product.price = round(product.price * (1 - product.discount_pct / 100))
        product.discount_applied = True
        product.velocity = "Promo Active"
        product.days_unsold = 1
        await db.commit()
        await db.refresh(product)

    lifetime, recent = await sales_maps(db, store.id)
    return product_payload(product, lifetime, recent)


@router.post("/discount-all")
async def apply_all_discounts(
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> dict:
    products = list(
        await db.scalars(
            select(Product).where(
                Product.store_id == store.id, Product.is_active.is_(True)
            )
        )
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
