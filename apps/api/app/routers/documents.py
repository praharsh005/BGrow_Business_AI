from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import DISCLAIMER
from app.db.base import get_db
from app.db.models import Document, FinanceInput, Store
from app.deps import get_current_store
from app.engine.formulas import health_score
from app.services.export import build_report_data, render_report
from app.services.overview import build_overview

router = APIRouter(prefix="/api/v1/documents", tags=["documents"])

EXPORT_FORMATS = "^(pdf|docx|xlsx|csv|json|txt)$"


@router.get("/report")
async def export_report(
    format: str = Query(default="pdf", pattern=EXPORT_FORMATS),
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> Response:
    overview = await build_overview(db, store)
    finance = await db.scalar(select(FinanceInput).where(FinanceInput.store_id == store.id))

    past_rev = finance.past_rev if finance else 620000
    projected = overview["forecast"]["projected_revenue"]
    growth_pct = (
        round((projected - past_rev) / past_rev * 100, 1) if past_rev > 0 else 0.0
    )
    health = health_score(
        finance.past_margin if finance else 19,
        finance.present_margin if finance else 28,
        growth_pct,
    )
    finance_dict = {
        "past_rev": past_rev,
        "past_margin": finance.past_margin if finance else 19,
        "present_margin": finance.present_margin if finance else 28,
        "past_debt": finance.past_debt if finance else 0,
        "debt_rate": finance.debt_rate if finance else 0,
    }

    data = build_report_data(store, overview, finance_dict, health, growth_pct)
    content, media_type, filename = render_report(data, format)

    db.add(
        Document(
            store_id=store.id,
            filename=filename,
            kind="report",
            direction="export",
            status="completed",
        )
    )
    await db.commit()

    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/disclaimer")
async def disclaimer() -> dict:
    return {"disclaimer": DISCLAIMER}
