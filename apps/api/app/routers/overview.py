from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import get_db
from app.db.models import Store
from app.deps import get_current_store
from app.services.overview import build_overview

router = APIRouter(prefix="/api/v1/overview", tags=["overview"])


@router.get("")
async def overview(
    daily_run_rate: Optional[float] = Query(default=None, ge=0, le=1_000_000),
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> dict:
    return await build_overview(db, store, daily_run_rate)
