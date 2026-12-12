from typing import Optional

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import DISCLAIMER
from app.data.schemes import SCHEMED_BY_ID, SCHEMES
from app.db.base import get_db
from app.db.models import FinanceInput, Store
from app.deps import get_current_store
from app.engine.formulas import health_score, refinance_savings, scheme_match_score
from app.schemas import SchemeOut
from app.services.export import render_dossier
from app.services.overview import build_overview

router = APIRouter(prefix="/api/v1/schemes", tags=["schemes"])


async def _context(db: AsyncSession, store: Store) -> dict:
    overview = await build_overview(db, store)
    finance = await db.scalar(select(FinanceInput).where(FinanceInput.store_id == store.id))
    annualized = overview["forecast"]["projected_revenue"] * 12
    has_debt = bool(finance and finance.past_debt > 0)
    past_rev = finance.past_rev if finance else 620000
    growth = (
        round((overview["forecast"]["projected_revenue"] - past_rev) / past_rev * 100, 1)
        if past_rev > 0
        else 0.0
    )
    score = health_score(
        finance.past_margin if finance else 19,
        finance.present_margin if finance else 28,
        growth,
    )
    return {
        "overview": overview,
        "finance": finance,
        "annualized": annualized,
        "has_debt": has_debt,
        "health": score,
    }


@router.get("", response_model=list[SchemeOut])
async def list_schemes(
    category: Optional[str] = Query(default=None),
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> list[SchemeOut]:
    ctx = await _context(db, store)
    items: list[SchemeOut] = []
    for scheme in SCHEMES:
        if category and category != "all" and scheme["category"] != category:
            continue
        score = scheme_match_score(ctx["annualized"], ctx["has_debt"], scheme["category"])
        items.append(SchemeOut(**{**scheme, "badge": f"{score}% Match", "match_score": score}))
    items.sort(key=lambda item: item.match_score, reverse=True)
    return items


@router.get("/{scheme_id}/dossier")
async def scheme_dossier(
    scheme_id: str,
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> dict:
    scheme = SCHEMED_BY_ID.get(scheme_id)
    if scheme is None:
        from fastapi import HTTPException

        raise HTTPException(status_code=404, detail="Scheme not found.")

    ctx = await _context(db, store)
    overview = ctx["overview"]
    finance = ctx["finance"]
    savings = refinance_savings(
        finance.past_debt if finance else 0, finance.debt_rate if finance else 0
    )
    score = scheme_match_score(ctx["annualized"], ctx["has_debt"], scheme["category"])
    return {
        "scheme": {**scheme, "badge": f"{score}% Match", "match_score": score},
        "merchant": {
            "name": store.name,
            "city": store.city,
            "state": store.state,
            "gst_verified": store.gst_verified,
        },
        "annualized_run_rate": ctx["annualized"],
        "health_score": ctx["health"],
        "today": overview["kpis"],
        "refinance": savings,
        "disclaimer": DISCLAIMER,
    }


@router.get("/{scheme_id}/packet", name="scheme_packet_get")
@router.post("/{scheme_id}/packet", name="scheme_packet_post")
async def scheme_packet(
    scheme_id: str,
    format: str = Query(default="pdf", pattern="^(pdf|docx|txt)$"),
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> Response:
    from fastapi import HTTPException

    scheme = SCHEMED_BY_ID.get(scheme_id)
    if scheme is None:
        raise HTTPException(status_code=404, detail="Scheme not found.")

    ctx = await _context(db, store)
    content, media_type, filename = render_dossier(
        store, scheme, ctx["overview"], ctx["health"], fmt=format
    )
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
