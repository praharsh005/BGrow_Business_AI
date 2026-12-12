"""SQLAlchemy ORM models — the transactional domain behind the BGrow dashboard."""
from __future__ import annotations

from datetime import date, datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.utcnow()


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    stores: Mapped[list["Store"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class Store(Base):
    __tablename__ = "stores"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(160), default="My Store")
    city: Mapped[str] = mapped_column(String(80), default="Hyderabad")
    state: Mapped[str] = mapped_column(String(80), default="Telangana")
    area_type: Mapped[str] = mapped_column(String(20), default="tier-1")
    gst_verified: Mapped[bool] = mapped_column(Boolean, default=True)
    monthly_goal: Mapped[float] = mapped_column(Float, default=750000.0)
    daily_target: Mapped[float] = mapped_column(Float, default=25000.0)
    avg_gross_margin: Mapped[float] = mapped_column(Float, default=0.403)
    fixed_daily_overhead: Mapped[float] = mapped_column(Float, default=1800.0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    user: Mapped["User"] = relationship(back_populates="stores")
    products: Mapped[list["Product"]] = relationship(
        back_populates="store", cascade="all, delete-orphan"
    )
    customers: Mapped[list["Customer"]] = relationship(
        back_populates="store", cascade="all, delete-orphan"
    )
    sales: Mapped[list["Sale"]] = relationship(
        back_populates="store", cascade="all, delete-orphan"
    )
    daily_metrics: Mapped[list["DailyMetric"]] = relationship(
        back_populates="store", cascade="all, delete-orphan"
    )
    finance_input: Mapped[Optional["FinanceInput"]] = relationship(
        back_populates="store", cascade="all, delete-orphan", uselist=False
    )
    chat_messages: Mapped[list["ChatMessage"]] = relationship(
        back_populates="store", cascade="all, delete-orphan"
    )
    stock_movements: Mapped[list["StockMovement"]] = relationship(
        back_populates="store", cascade="all, delete-orphan"
    )


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (
        UniqueConstraint("store_id", "sku", name="uq_product_store_sku"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(
        ForeignKey("stores.id", ondelete="CASCADE"), index=True
    )
    sku: Mapped[str] = mapped_column(String(40))
    name: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(80), default="General")
    stock: Mapped[int] = mapped_column(Integer, default=0)
    cost: Mapped[float] = mapped_column(Float, default=0)
    price: Mapped[float] = mapped_column(Float, default=0)
    days_unsold: Mapped[int] = mapped_column(Integer, default=0)
    velocity: Mapped[str] = mapped_column(String(40), default="Fast Moving")
    discount_pct: Mapped[int] = mapped_column(Integer, default=0)
    discount_applied: Mapped[bool] = mapped_column(Boolean, default=False)
    # Replenishment controls: alert when stock <= reorder_level.
    reorder_level: Mapped[int] = mapped_column(Integer, default=10)
    supplier: Mapped[str] = mapped_column(String(160), default="")
    # Soft archive keeps sold SKUs and their sale history intact.
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    store: Mapped["Store"] = relationship(back_populates="products")
    movements: Mapped[list["StockMovement"]] = relationship(
        back_populates="product", cascade="all, delete-orphan"
    )


class Customer(Base):
    __tablename__ = "customers"

    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(
        ForeignKey("stores.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(160))
    phone: Mapped[str] = mapped_column(String(40), index=True)
    visits: Mapped[int] = mapped_column(Integer, default=0)
    total_spend: Mapped[float] = mapped_column(Float, default=0)
    last_item: Mapped[str] = mapped_column(String(200), default="")
    tier: Mapped[str] = mapped_column(String(40), default="New Verified Buyer")
    rating: Mapped[int] = mapped_column(Integer, default=5)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    store: Mapped["Store"] = relationship(back_populates="customers")


class Sale(Base):
    __tablename__ = "sales"

    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(
        ForeignKey("stores.id", ondelete="CASCADE"), index=True
    )
    customer_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("customers.id", ondelete="SET NULL"), nullable=True
    )
    product_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("products.id", ondelete="SET NULL"), nullable=True
    )
    customer_name: Mapped[str] = mapped_column(String(160))
    customer_phone: Mapped[str] = mapped_column(String(40), default="")
    item_name: Mapped[str] = mapped_column(String(200), default="")
    qty: Mapped[int] = mapped_column(Integer, default=1)
    amount: Mapped[float] = mapped_column(Float, default=0)
    profit: Mapped[float] = mapped_column(Float, default=0)
    rating: Mapped[int] = mapped_column(Integer, default=5)
    source: Mapped[str] = mapped_column(String(40), default="BGrow POS")
    payment_mode: Mapped[str] = mapped_column(String(40), default="UPI / QR")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)

    store: Mapped["Store"] = relationship(back_populates="sales")


class DailyMetric(Base):
    __tablename__ = "daily_metrics"
    __table_args__ = (UniqueConstraint("store_id", "date", name="uq_metric_store_date"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(
        ForeignKey("stores.id", ondelete="CASCADE"), index=True
    )
    date: Mapped[date] = mapped_column(Date, index=True)
    sales: Mapped[float] = mapped_column(Float, default=0)
    profit: Mapped[float] = mapped_column(Float, default=0)
    tx_count: Mapped[int] = mapped_column(Integer, default=0)

    store: Mapped["Store"] = relationship(back_populates="daily_metrics")


class FinanceInput(Base):
    __tablename__ = "finance_inputs"

    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(
        ForeignKey("stores.id", ondelete="CASCADE"), unique=True, index=True
    )
    past_rev: Mapped[float] = mapped_column(Float, default=620000)
    past_margin: Mapped[float] = mapped_column(Float, default=19)
    past_debt: Mapped[float] = mapped_column(Float, default=450000)
    present_margin: Mapped[float] = mapped_column(Float, default=28)
    present_rev: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    debt_rate: Mapped[float] = mapped_column(Float, default=18.5)
    manual_override: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)

    store: Mapped["Store"] = relationship(back_populates="finance_input")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(
        ForeignKey("stores.id", ondelete="CASCADE"), index=True
    )
    role: Mapped[str] = mapped_column(String(20))  # "user" | "assistant"
    content: Mapped[str] = mapped_column(Text)
    actions_json: Mapped[str] = mapped_column(Text, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)

    store: Mapped["Store"] = relationship(back_populates="chat_messages")


class StockMovement(Base):
    """Append-only audit ledger for every stock change.

    `qty` is the signed delta applied to ``Product.stock`` (positive = intake,
    negative = sale/adjustment). Sales recorded through POS/import also append a
    row, so the ledger reconciles with the on-hand quantity.
    """

    __tablename__ = "stock_movements"

    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(
        ForeignKey("stores.id", ondelete="CASCADE"), index=True
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String(20), default="restock")
    qty: Mapped[int] = mapped_column(Integer, default=0)
    unit_cost: Mapped[float] = mapped_column(Float, default=0)
    note: Mapped[str] = mapped_column(String(255), default="")
    reference: Mapped[str] = mapped_column(String(120), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)

    store: Mapped["Store"] = relationship(back_populates="stock_movements")
    product: Mapped["Product"] = relationship(back_populates="movements")


class Document(Base):
    """Audit trail for imports/exports (retention + deletion-on-request support)."""

    __tablename__ = "documents"

    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(
        ForeignKey("stores.id", ondelete="CASCADE"), index=True
    )
    filename: Mapped[str] = mapped_column(String(255))
    kind: Mapped[str] = mapped_column(String(40), default="report")
    direction: Mapped[str] = mapped_column(String(10), default="export")  # import|export
    status: Mapped[str] = mapped_column(String(20), default="completed")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
