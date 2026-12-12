from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import DISCLAIMER
from app.db.base import get_db
from app.db.models import FinanceInput, Store
from app.deps import get_current_store
from app.engine.formulas import (
    capital_structure,
    health_score,
    new_venture_pricing,
    refinance_savings,
)
from app.schemas import FinanceInputsIn, FinanceInputsOut, PricingRequest
from app.services.overview import build_overview

router = APIRouter(prefix="/api/v1/finance", tags=["finance"])

PRESETS = {
    "apparel": {
        "category": "Retail Apparel & Ethnic Boutique",
        "investment": 850000,
        "rent": 28000,
        "workers": 3,
        "wage_per_worker": 14000,
        "overheads": 12000,
        "unit_cost": 550,
        "monthly_units": 420,
        "target_profit": 65000,
    },
    "cafe": {
        "category": "Cafe, Bakery & QSR Food Joint",
        "investment": 650000,
        "rent": 32000,
        "workers": 4,
        "wage_per_worker": 13500,
        "overheads": 18000,
        "unit_cost": 75,
        "monthly_units": 2400,
        "target_profit": 80000,
    },
    "kirana": {
        "category": "Hyper-Local Kirana & Supermarket",
        "investment": 1200000,
        "rent": 35000,
        "workers": 3,
        "wage_per_worker": 13000,
        "overheads": 14000,
        "unit_cost": 180,
        "monthly_units": 1800,
        "target_profit": 75000,
    },
}


async def _get_or_create_input(db: AsyncSession, store: Store) -> FinanceInput:
    record = await db.scalar(select(FinanceInput).where(FinanceInput.store_id == store.id))
    if record is None:
        record = FinanceInput(store_id=store.id)
        db.add(record)
        await db.flush()
    return record


def _verdict(score: int) -> str:
    if score >= 82:
        return "Prime eligibility for collateral-free CGTMSE & MUDRA Tarun refinancing."
    if score >= 68:
        return "Eligible for most working-capital schemes; reduce debt cost to strengthen the file."
    return "Focus on margin recovery and GST-disciplined billing before fresh credit applications."


@router.get("/inputs", response_model=FinanceInputsOut)
async def get_inputs(
    store: Store = Depends(get_current_store), db: AsyncSession = Depends(get_db)
) -> FinanceInput:
    return await _get_or_create_input(db, store)


@router.put("/inputs", response_model=FinanceInputsOut)
async def update_inputs(
    payload: FinanceInputsIn,
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> FinanceInput:
    record = await _get_or_create_input(db, store)
    record.past_rev = payload.past_rev
    record.past_margin = payload.past_margin
    record.past_debt = payload.past_debt
    record.present_margin = payload.present_margin
    record.debt_rate = payload.debt_rate
    record.manual_override = payload.manual_override
    record.present_rev = payload.present_rev
    await db.commit()
    await db.refresh(record)
    return record


@router.get("/health")
async def finance_health(
    store: Store = Depends(get_current_store), db: AsyncSession = Depends(get_db)
) -> dict:
    record = await _get_or_create_input(db, store)
    overview = await build_overview(db, store)

    live_revenue = overview["forecast"]["projected_revenue"]
    present_rev = (
        record.present_rev
        if record.manual_override and record.present_rev
        else live_revenue
    )
    growth_pct = (
        round((present_rev - record.past_rev) / record.past_rev * 100, 1)
        if record.past_rev > 0
        else 0.0
    )
    score = health_score(record.past_margin, record.present_margin, growth_pct)

    return {
        "inputs": {
            "past_rev": record.past_rev,
            "past_margin": record.past_margin,
            "past_debt": record.past_debt,
            "present_margin": record.present_margin,
            "present_rev": present_rev,
            "debt_rate": record.debt_rate,
            "manual_override": record.manual_override,
        },
        "live_revenue": live_revenue,
        "present_rev": present_rev,
        "growth_pct": growth_pct,
        "health_score": score,
        "verdict": _verdict(score),
        "structure": capital_structure(present_rev),
        "refinance": refinance_savings(record.past_debt, record.debt_rate),
        "disclaimer": DISCLAIMER,
    }


@router.post("/pricing")
async def pricing_assess(payload: PricingRequest) -> dict:
    return new_venture_pricing(
        category=payload.category,
        investment=payload.investment,
        rent=payload.rent,
        workers=payload.workers,
        wage_per_worker=payload.wage_per_worker,
        overheads=payload.overheads,
        unit_cost=payload.unit_cost,
        monthly_units=payload.monthly_units,
        target_profit=payload.target_profit,
    )


@router.get("/presets")
async def pricing_presets() -> dict:
    return {"presets": PRESETS}
