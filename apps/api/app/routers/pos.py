import random
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.base import get_db
from app.db.models import Product, Sale, Store
from app.deps import get_current_store, rate_limiter
from app.schemas import SaleCreate, SaleOut
from app.services.ingest import apply_rows, parse_rows
from app.services.sales import StockError, record_sale

router = APIRouter(prefix="/api/v1/pos", tags=["pos"])

CONNECTORS = [
    {
        "name": "Vyapar Billing",
        "mode": "Auto-Sync",
        "description": "Syncs retail GST invoices, UPI payments and customer contacts.",
        "status": "Connected",
        "icon": "check-circle",
    },
    {
        "name": "Tally Prime ERP",
        "mode": "Live API",
        "description": "Bi-directional ledger sync for COGS, fixed overheads and GST reconciliation.",
        "status": "Connected",
        "icon": "check-circle",
    },
    {
        "name": "Shopify / Zoho POS",
        "mode": "Webhook",
        "description": "Instant webhook listener for online / WhatsApp catalog orders.",
        "status": "Listening",
        "icon": "radio",
    },
]


@router.get("/ledger", response_model=list[SaleOut])
async def ledger(
    store: Store = Depends(get_current_store), db: AsyncSession = Depends(get_db)
) -> list[Sale]:
    rows = await db.scalars(
        select(Sale)
        .where(Sale.store_id == store.id)
        .order_by(Sale.created_at.desc())
        .limit(50)
    )
    return list(rows)


@router.post("/sales", response_model=SaleOut)
async def create_sale(
    payload: SaleCreate,
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
    _: None = Depends(rate_limiter("pos", 120)),
) -> Sale:
    product = await db.scalar(
        select(Product).where(Product.id == payload.product_id, Product.store_id == store.id)
    )
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found in this store.")

    try:
        sale = await record_sale(
            db,
            store,
            customer_name=payload.customer_name.strip(),
            customer_phone=payload.customer_phone.strip(),
            product=product,
            qty=payload.qty,
            rating=payload.rating,
            source=payload.source,
            payment_mode=payload.payment_mode,
        )
    except StockError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    await db.commit()
    await db.refresh(sale)
    return sale


@router.get("/connectors")
async def connectors(
    store: Store = Depends(get_current_store),
) -> dict:
    return {
        "connectors": CONNECTORS,
        "note": (
            "Demo sync is simulated. Real ingestion works by uploading the CSV/XLSX "
            "export from the billing app — use 'Import bills'."
        ),
    }


@router.post("/sync", response_model=SaleOut)
async def sync_external(
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
    _: None = Depends(rate_limiter("pos-sync", 30)),
) -> Sale:
    """Demo-mode connector pull. Real connectors use POST /pos/import."""
    products = list(
        await db.scalars(
            select(Product).where(Product.store_id == store.id, Product.stock > 1)
        )
    )
    if not products:
        raise HTTPException(status_code=409, detail="No in-stock products to sync against.")

    samples = [
        ("Vikramaditya Rao", "+91 98482 11900", "Vyapar Sync"),
        ("Deepika Nair", "+91 99630 55412", "Tally Sync"),
        ("Arjun Reddy", "+91 98480 22118", "Shopify / Zoho"),
    ]
    customer, phone, source = random.choice(samples)
    product = random.choice(products)
    qty = 1 if product.stock < 3 else random.randint(1, 2)

    try:
        sale = await record_sale(
            db,
            store,
            customer_name=customer,
            customer_phone=phone,
            product=product,
            qty=qty,
            rating=5,
            source=source,
            payment_mode="UPI / QR",
        )
    except StockError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    await db.commit()
    await db.refresh(sale)
    return sale


@router.post("/import")
async def import_bills(
    file: UploadFile = File(...),
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
    _: None = Depends(rate_limiter("upload", settings.RATE_LIMIT_UPLOAD)),
) -> dict:
    extension = Path(file.filename or "").suffix.lower()
    if extension not in {".csv", ".txt", ".json", ".xlsx", ".xlsm", ".pdf"}:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Upload CSV, XLSX, JSON, TXT or PDF.",
        )

    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File is larger than {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )
    if not content:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")

    try:
        rows = parse_rows(file.filename or "upload.csv", content)
    except Exception as exc:  # noqa: BLE001 — surface parser errors as 400s
        raise HTTPException(status_code=400, detail=f"Could not parse the file: {exc}") from exc

    if not rows:
        raise HTTPException(
            status_code=422,
            detail=(
                "No bill rows detected. Expected columns: customer, phone, item, qty, amount."
            ),
        )

    summary = await apply_rows(db, store, rows)
    await db.commit()
    return {"filename": file.filename, **summary}
