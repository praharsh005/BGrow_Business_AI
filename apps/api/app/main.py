"""BGrow (SIH26091) — FastAPI application entry point.

Dual-engine backend: a deterministic, unit-tested financial engine plus an advisory
LLM layer (Gemini primary / Groq fallback) that is never allowed to invent numbers.
"""
from __future__ import annotations

import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import DISCLAIMER, settings
from app.db.base import SessionLocal, init_db
from app.db.seed import ensure_demo_user
from app.routers import (
    auth,
    copilot,
    customers,
    documents,
    finance,
    inventory,
    overview,
    pos,
    schemes,
)
from app.schemas import BusinessProfile, FinancialSummary
from app.engine.formulas import (
    break_even_sales,
    capital_structuring_benchmark,
    payback_period,
    working_capital_runway,
)

logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s %(levelname)s %(name)s :: %(message)s",
)
logger = logging.getLogger("bgrow")


@asynccontextmanager
async def lifespan(_: FastAPI):
    await init_db()
    async with SessionLocal() as session:
        await ensure_demo_user(session)
    logger.info("BGrow API ready (environment=%s)", settings.ENVIRONMENT)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.VERSION,
    description=(
        "AI-driven hyper-local business advisory & financial structuring backend. "
        "All numbers come from the deterministic engine; the LLM only narrates them."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = uuid.uuid4().hex[:12]
    started = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        logger.exception("Unhandled error [request_id=%s %s %s]", request_id, request.method, request.url.path)
        raise
    duration_ms = (time.perf_counter() - started) * 1000
    response.headers["X-Request-ID"] = request_id
    logger.info(
        "%s %s -> %s (%.1f ms) [%s]",
        request.method,
        request.url.path,
        response.status_code,
        duration_ms,
        request_id,
    )
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled exception on %s", request.url.path, exc_info=exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error.", "code": "internal_error"},
    )


# --------------------------------------------------------------------------- #
# Routers
# --------------------------------------------------------------------------- #
for router in (
    auth.router,
    overview.router,
    pos.router,
    inventory.router,
    finance.router,
    schemes.router,
    customers.router,
    copilot.router,
    documents.router,
):
    app.include_router(router)


# --------------------------------------------------------------------------- #
# Health + legacy contract
# --------------------------------------------------------------------------- #
@app.get("/health", tags=["system"])
async def health() -> dict:
    """Used by both web and mobile clients to detect Render cold-start wake-up."""
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
        "disclaimer": DISCLAIMER,
    }


@app.get("/", tags=["system"])
async def root() -> dict:
    return {
        "name": settings.APP_NAME,
        "version": settings.VERSION,
        "docs": "/docs",
        "health": "/health",
    }


# --- Legacy 8-input financial profile contract (kept for parity/tests) ---
_DEFAULT_GROSS_MARGIN_BY_TYPE = {
    "retail": 30.0,
    "food-service": 25.0,
    "services": 45.0,
    "manufacturing": 20.0,
}


@app.post("/api/financial-summary", response_model=FinancialSummary, tags=["legacy"])
async def financial_summary(profile: BusinessProfile) -> FinancialSummary:
    gross_margin = profile.gross_margin_percent_override or _DEFAULT_GROSS_MARGIN_BY_TYPE.get(
        profile.business_type, 30.0
    )
    monthly_net_profit = profile.expected_sales_revenue - profile.expected_monthly_expenses

    be = break_even_sales(profile.expected_monthly_expenses, gross_margin)
    allocation = capital_structuring_benchmark(profile.available_capital)
    runway = working_capital_runway(
        allocation["working_capital_allocation"], profile.expected_monthly_expenses
    )
    payback = payback_period(profile.available_capital, monthly_net_profit)

    return FinancialSummary(
        break_even_sales=be.value,
        break_even_note=be.note,
        working_capital_runway_months=runway.value,
        runway_note=runway.note,
        capex_allocation=allocation["capex_allocation"],
        working_capital_allocation=allocation["working_capital_allocation"],
        contingency_allocation=allocation["contingency_allocation"],
        payback_period_months=payback.value,
        payback_note=payback.note,
        disclaimer=DISCLAIMER,
    )
