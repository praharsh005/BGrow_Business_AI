"""Pydantic v2 schemas — the API contract mirrored by packages/shared-types."""
from __future__ import annotations

import re
from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

# --------------------------------------------------------------------------- #
# Auth & account
# --------------------------------------------------------------------------- #
class RegisterRequest(BaseModel):
    email: str
    name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=6, max_length=72)
    store_name: str = Field(default="My Store", max_length=160)
    city: str = Field(default="Hyderabad", max_length=80)
    state: str = Field(default="Telangana", max_length=80)
    area_type: Literal["tier-1", "tier-2", "tier-3"] = "tier-1"
    seed_demo: bool = True

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        value = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Enter a valid email address.")
        return value


class LoginRequest(BaseModel):
    email: str
    password: str


class DeleteAccountRequest(BaseModel):
    """Password confirmation for irreversible account deletion (GDPR-style erasure)."""

    password: str = Field(min_length=1, max_length=72)


class StoreOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    city: str
    state: str
    area_type: str
    gst_verified: bool
    monthly_goal: float
    daily_target: float
    avg_gross_margin: float
    fixed_daily_overhead: float


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    name: str
    store: Optional[StoreOut] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --------------------------------------------------------------------------- #
# Products / inventory
# --------------------------------------------------------------------------- #
class ProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sku: str
    name: str
    category: str
    stock: int
    cost: float
    price: float
    days_unsold: int
    velocity: str
    discount_pct: int
    discount_applied: bool


# --------------------------------------------------------------------------- #
# Sales / POS
# --------------------------------------------------------------------------- #
class SaleCreate(BaseModel):
    customer_name: str = Field(min_length=1, max_length=160)
    customer_phone: str = Field(default="", max_length=40)
    product_id: int
    qty: int = Field(default=1, ge=1, le=50)
    rating: int = Field(default=5, ge=1, le=5)
    payment_mode: str = Field(default="UPI / QR", max_length=40)
    source: str = Field(default="BGrow POS", max_length=40)


class SaleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    customer_name: str
    customer_phone: str
    item_name: str
    qty: int
    amount: float
    profit: float
    rating: int
    source: str
    payment_mode: str
    created_at: datetime


class SyncRequest(BaseModel):
    mode: Literal["demo", "file"] = "demo"


# --------------------------------------------------------------------------- #
# Customers / CRM
# --------------------------------------------------------------------------- #
class CustomerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    phone: str
    visits: int
    total_spend: float
    last_item: str
    tier: str
    rating: int


# --------------------------------------------------------------------------- #
# Finance
# --------------------------------------------------------------------------- #
class FinanceInputsIn(BaseModel):
    past_rev: float = Field(default=620000, ge=0)
    past_margin: float = Field(default=19, ge=-100, le=100)
    past_debt: float = Field(default=450000, ge=0)
    present_margin: float = Field(default=28, ge=-100, le=100)
    debt_rate: float = Field(default=18.5, ge=0, le=100)
    manual_override: bool = False
    present_rev: Optional[float] = Field(default=None, ge=0)


class FinanceInputsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    past_rev: float
    past_margin: float
    past_debt: float
    present_margin: float
    present_rev: Optional[float] = None
    debt_rate: float
    manual_override: bool


class PricingRequest(BaseModel):
    category: str = "Retail Apparel & Ethnic Boutique"
    investment: float = Field(default=850000, ge=0)
    rent: float = Field(default=28000, ge=0)
    workers: int = Field(default=3, ge=0, le=500)
    wage_per_worker: float = Field(default=14000, ge=0)
    overheads: float = Field(default=12000, ge=0)
    unit_cost: float = Field(default=550, gt=0)
    monthly_units: int = Field(default=420, ge=1, le=100000)
    target_profit: float = Field(default=65000, ge=0)


# --------------------------------------------------------------------------- #
# Schemes
# --------------------------------------------------------------------------- #
class SchemeOut(BaseModel):
    id: str
    category: str
    badge: str
    match_score: int
    title: str
    limit: str
    interest: str
    subsidy: str
    desc: str


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)


# --------------------------------------------------------------------------- #
# Legacy financial-profile contract (docs/REQUIREMENTS.md) — kept for parity
# --------------------------------------------------------------------------- #
class BusinessProfile(BaseModel):
    business_type: str = Field(..., description="Industry category, e.g. 'food-service'")
    location_city: str
    location_state: str
    location_postal_code: str
    location_area_type: str = Field(..., description="'tier-1' | 'tier-2' | 'tier-3'")
    available_capital: float = Field(..., ge=0)
    expected_monthly_expenses: float = Field(..., ge=0)
    expected_sales_revenue: float = Field(..., ge=0)
    business_experience_years: int = Field(..., ge=0)
    number_of_employees: int = Field(..., ge=0)
    business_goals: str = ""
    gross_margin_percent_override: Optional[float] = Field(default=None, ge=0, le=100)


class FinancialSummary(BaseModel):
    break_even_sales: Optional[float]
    break_even_note: Optional[str] = None
    working_capital_runway_months: Optional[float]
    runway_note: Optional[str] = None
    capex_allocation: float
    working_capital_allocation: float
    contingency_allocation: float
    payback_period_months: Optional[float]
    payback_note: Optional[str] = None
    disclaimer: str = (
        "Advisory Notice: Financial projections and AI insights are algorithmic "
        "estimates for planning purposes, not guaranteed financial advice."
    )
