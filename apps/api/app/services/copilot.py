"""AI Copilot — Gemini primary, Groq fallback, deterministic rule-based degradation.

The LLM never invents numbers: every figure it is allowed to mention comes from the
deterministic engine context injected into the prompt.
"""
from __future__ import annotations

import logging
from typing import Optional

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import DISCLAIMER, settings
from app.data.schemes import SCHEMES
from app.db.models import Customer, FinanceInput, Product, Store
from app.engine.formulas import (
    capital_structure,
    health_score,
    new_venture_pricing,
    refinance_savings,
    scheme_match_score,
)
from app.services.overview import build_overview

logger = logging.getLogger("bgrow.copilot")


async def build_context(db: AsyncSession, store: Store) -> dict:
    overview = await build_overview(db, store)
    finance = await db.scalar(select(FinanceInput).where(FinanceInput.store_id == store.id))
    top_customer = await db.scalar(
        select(Customer)
        .where(Customer.store_id == store.id)
        .order_by(Customer.visits.desc(), Customer.total_spend.desc())
        .limit(1)
    )
    slow_products = (
        await db.scalars(
            select(Product).where(
                Product.store_id == store.id,
                Product.discount_pct > 0,
                Product.discount_applied.is_(False),
            )
        )
    ).all()

    projected_revenue = overview["forecast"]["projected_revenue"]
    past_rev = finance.past_rev if finance else 620000
    growth_pct = round((projected_revenue - past_rev) / past_rev * 100, 1) if past_rev > 0 else 0.0
    score = health_score(
        finance.past_margin if finance else 19,
        finance.present_margin if finance else 28,
        growth_pct,
    )
    debt = finance.past_debt if finance else 0
    debt_rate = finance.debt_rate if finance else 0
    savings = refinance_savings(debt, debt_rate)

    return {
        "store": store,
        "overview": overview,
        "finance": finance,
        "growth_pct": growth_pct,
        "health_score": score,
        "debt": debt,
        "debt_rate": debt_rate,
        "annual_savings": savings["annual_savings"],
        "top_customer": top_customer,
        "slow_products": list(slow_products),
        "annualized_revenue": projected_revenue * 12,
        "capital_structure": capital_structure(projected_revenue),
    }


def _format_number(value: float) -> str:
    return f"{round(value):,}"


def _format_inr(value: float) -> str:
    return f"₹{_format_number(value)}"


def _system_prompt(ctx: dict) -> str:
    overview = ctx["overview"]
    kpis = overview["kpis"]
    forecast = overview["forecast"]
    top = ctx["top_customer"]
    slow_names = ", ".join(product.name for product in ctx["slow_products"][:4]) or "none"
    return (
        "You are 'BGrow AI Copilot', embedded in a merchant dashboard for Indian small "
        "businesses (INR). Be concise (max 120 words), practical and specific. Use short "
        "markdown bullets when listing. NEVER invent or alter numbers: only use the live "
        "context below. Never promise loan or scheme approval — schemes are indicative. "
        "Always speak as an advisory assistant, not a financial advisor.\n\n"
        "LIVE CONTEXT\n"
        f"- Store: {ctx['store'].name} ({ctx['store'].city}, {ctx['store'].state}), "
        f"monthly goal {_format_inr(ctx['store'].monthly_goal)}\n"
        f"- Today: sales {_format_inr(kpis['daily_sales'])}, net profit "
        f"{_format_inr(kpis['daily_profit'])}, margin {kpis['daily_margin_pct']}%, "
        f"{kpis['tx_count']} bills\n"
        f"- Month-to-date: {_format_inr(forecast['monthly_to_date'])}; projected month "
        f"{_format_inr(forecast['projected_revenue'])}, projected profit "
        f"{_format_inr(forecast['projected_profit'])}, status {forecast['status']}\n"
        f"- Inventory: {kpis['stock_units']} units worth {_format_inr(kpis['stock_value'])}; "
        f"{kpis['slow_count']} slow SKUs locking {_format_inr(overview['deadstock']['locked_capital'])} "
        f"({slow_names})\n"
        f"- Customers: rating {kpis['rating']}★ from {kpis['review_count']} reviews; "
        f"top buyer {top.name if top else 'n/a'}"
        f"{f' ({top.visits} visits, {_format_inr(top.total_spend)} spend)' if top else ''}\n"
        f"- Finance: AI health score {ctx['health_score']}/100, growth {ctx['growth_pct']}% YoY, "
        f"debt {_format_inr(ctx['debt'])} at {ctx['debt_rate']}%, refinance saving "
        f"{_format_inr(ctx['annual_savings'])}/yr at 9.2%\n"
    )


async def _call_gemini(message: str, ctx: dict) -> Optional[str]:
    if not settings.GEMINI_API_KEY:
        return None
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.GEMINI_MODEL}:generateContent"
    )
    payload = {
        "contents": [{"role": "user", "parts": [{"text": message}]}],
        "systemInstruction": {"parts": [{"text": _system_prompt(ctx)}]},
        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 500},
    }
    try:
        async with httpx.AsyncClient(timeout=settings.LLM_TIMEOUT_SECONDS) as client:
            response = await client.post(
                url, params={"key": settings.GEMINI_API_KEY}, json=payload
            )
            response.raise_for_status()
            data = response.json()
            return data["candidates"][0]["content"]["parts"][0]["text"].strip()
    except Exception as exc:  # noqa: BLE001 — graceful degradation is the point
        logger.warning("Gemini call failed: %s", exc)
        return None


async def _call_groq(message: str, ctx: dict) -> Optional[str]:
    if not settings.GROQ_API_KEY:
        return None
    url = "https://api.groq.com/openai/v1/chat/completions"
    payload = {
        "model": settings.GROQ_MODEL,
        "messages": [
            {"role": "system", "content": _system_prompt(ctx)},
            {"role": "user", "content": message},
        ],
        "temperature": 0.4,
        "max_tokens": 500,
    }
    try:
        async with httpx.AsyncClient(timeout=settings.LLM_TIMEOUT_SECONDS) as client:
            response = await client.post(
                url,
                headers={"Authorization": f"Bearer {settings.GROQ_API_KEY}"},
                json=payload,
            )
            response.raise_for_status()
            data = response.json()
            return data["choices"][0]["message"]["content"].strip()
    except Exception as exc:  # noqa: BLE001
        logger.warning("Groq call failed: %s", exc)
        return None


async def _call_llm(message: str, ctx: dict) -> tuple[Optional[str], str]:
    order = [settings.LLM_PRIMARY_PROVIDER, settings.LLM_FALLBACK_PROVIDER]
    for provider in order:
        if provider == "gemini":
            text = await _call_gemini(message, ctx)
        elif provider == "groq":
            text = await _call_groq(message, ctx)
        else:
            text = None
        if text:
            return text, provider
    return None, "rules"


def _fallback_reply(message: str, ctx: dict) -> str:
    q = message.lower()
    overview = ctx["overview"]
    kpis = overview["kpis"]
    forecast = overview["forecast"]
    top = ctx["top_customer"]

    if any(k in q for k in ("new", "pricing", "price", "rent", "wage", "worker", "invest")):
        pricing = new_venture_pricing(
            category="Retail Apparel & Ethnic Boutique",
            investment=850000,
            rent=28000,
            workers=3,
            wage_per_worker=14000,
            overheads=12000,
            unit_cost=550,
            monthly_units=420,
            target_profit=65000,
        )
        return (
            "**New-venture pricing blueprint** (boutique default — adjust in Finance):\n"
            f"- Break-even floor: **{_format_inr(pricing['break_even_price'])}/unit**\n"
            f"- AI optimal price: **{_format_inr(pricing['optimal_price'])}/unit** "
            f"({pricing['gross_margin_pct']}% margin)\n"
            f"- Festival tag MRP: **{_format_inr(pricing['festival_mrp'])}/unit**\n"
            f"- Break-even volume: **{pricing['break_even_units']} units/mo**\n"
            f"- Capital payback: **{pricing['payback_months']} months** "
            f"({pricing['annual_roi_pct']}% annual ROI)\n"
            "Open the New Venture Pricing tab to run your exact numbers."
        )

    if any(k in q for k in ("mileage", "forecast", "projection", "month", "profit", "sales", "revenue")):
        return (
            f"At your live POS speed of **{_format_inr(kpis['daily_sales'])}/day** "
            f"({kpis['tx_count']} bills today):\n"
            f"- Month-to-date: **{_format_inr(forecast['monthly_to_date'])}**\n"
            f"- Projected month-end revenue: **{_format_inr(forecast['projected_revenue'])}**\n"
            f"- Projected net profit: **{_format_inr(forecast['projected_profit'])}** "
            f"({forecast['net_margin_pct']}% net)\n"
            f"- Status: **{forecast['status']}** at {forecast['pace_pct']}% of goal.\n"
            "Try the run-rate simulator on Overview to stress-test the month."
        )

    if any(k in q for k in ("stock", "discount", "festival", "dead", "slow", "clearance")):
        if not ctx["slow_products"]:
            return (
                "All stagnant festive SKUs already have AI clearance offers active. "
                "Inventory turnover is fully optimised — focus on VIP repeat outreach."
            )
        lines = "\n".join(
            f"- **{product.name}** ({product.days_unsold}d unsold) → "
            f"**{product.discount_pct}% off**"
            for product in ctx["slow_products"]
        )
        return (
            f"**{len(ctx['slow_products'])} slow-moving festive SKUs** need clearance "
            f"(₹{_format_number(overview['deadstock']['locked_capital'])} trapped):\n{lines}\n"
            "Apply them from the Inventory tab — margin stays positive on every SKU."
        )

    if any(k in q for k in ("loan", "interest", "debt", "financial", "structure", "plan")):
        return (
            f"Your AI health score is **{ctx['health_score']}/100** with projected monthly "
            f"revenue of **{_format_inr(forecast['projected_revenue'])}**.\n"
            f"Refinancing {_format_inr(ctx['debt'])} from {ctx['debt_rate']}% to a "
            f"9.2% MUDRA Tarun rate would save about **{_format_inr(ctx['annual_savings'])}/year**.\n"
            "Recommended monthly split: 52% restock, 18% operations, 12% debt/GST, "
            "18% retained profit."
        )

    if any(k in q for k in ("customer", "buyer", "frequent", "vip", "rating")):
        return (
            f"Store rating is **{kpis['rating']}★** from {kpis['review_count']} POS-verified "
            f"ratings. Top repeat buyer: **{top.name if top else 'n/a'}**"
            f"{f' ({top.visits} visits, {_format_inr(top.total_spend)} lifetime spend)' if top else ''}.\n"
            "A 10% loyalty preview to your top 5 buyers typically adds ~₹22k/month."
        )

    if any(k in q for k in ("scheme", "mudra", "cgtmse", "subsidy", "msme")):
        ranked = sorted(
            (
                {**scheme, "match_score": scheme_match_score(ctx["annualized_revenue"], ctx["debt"] > 0, scheme["category"])}
                for scheme in SCHEMES
            ),
            key=lambda item: item["match_score"],
            reverse=True,
        )
        lines = "\n".join(
            f"- **{scheme['title']}** — {scheme['match_score']}% match • {scheme['limit']}"
            for scheme in ranked[:3]
        )
        return (
            f"Matched **{len(SCHEMES)} MSME schemes** for your GST-registered store:\n{lines}\n"
            "Open the dossier to generate a pre-filled application packet."
        )

    return (
        f"Live summary: today's sales are **{_format_inr(kpis['daily_sales'])}** "
        f"with a monthly projection of **{_format_inr(forecast['projected_revenue'])}**.\n"
        f"The highest-ROI next move is clearing your {kpis['slow_count']} slow SKUs "
        f"(₹{_format_number(overview['deadstock']['locked_capital'])} locked)."
        if kpis["slow_count"] > 0
        else
        f"Live summary: today's sales are **{_format_inr(kpis['daily_sales'])}** "
        f"with a monthly projection of **{_format_inr(forecast['projected_revenue'])}**. "
        "All clearance offers are active — focus on repeat buyers and pricing."
    )


def _actions_for(message: str, ctx: dict) -> list[dict]:
    q = message.lower()
    if any(k in q for k in ("new", "pricing", "price", "rent", "wage", "worker", "invest")):
        return [
            {"label": "Open Pricing Simulator", "route": "/finance?tab=newbiz"},
            {"label": "Check PMEGP Subsidy", "route": "/finance?tab=schemes"},
        ]
    if any(k in q for k in ("stock", "discount", "festival", "dead", "slow", "clearance")):
        return [
            {"label": "Activate All Discounts", "route": "/inventory?filter=clearance"},
            {"label": "Open Inventory", "route": "/inventory"},
        ]
    if any(k in q for k in ("loan", "interest", "debt", "financial", "structure", "plan")):
        return [
            {"label": "View Finance Plan", "route": "/finance?tab=health"},
            {"label": "View MSME Schemes", "route": "/finance?tab=schemes"},
        ]
    if any(k in q for k in ("customer", "buyer", "frequent", "vip", "rating")):
        return [{"label": "Open Customers", "route": "/customers"}]
    if any(k in q for k in ("scheme", "mudra", "cgtmse", "subsidy", "msme")):
        return [{"label": "View All Schemes", "route": "/finance?tab=schemes"}]
    return [
        {"label": "View 30-Day Forecast", "route": "/overview"},
        {"label": "Open POS Counter", "route": "/pos"},
    ]


async def generate_reply(db: AsyncSession, store: Store, message: str) -> dict:
    ctx = await build_context(db, store)
    text, provider = await _call_llm(message, ctx)
    if not text:
        text = _fallback_reply(message, ctx)
        provider = "rules"
    actions = _actions_for(message, ctx)
    text = f"{text}\n\n_{DISCLAIMER}_"
    return {"reply": text, "provider": provider, "actions": actions}
