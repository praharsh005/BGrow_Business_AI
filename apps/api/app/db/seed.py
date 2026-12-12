"""Idempotent demo seed — recreates the RoopSangam Lifestyle store from the design."""
from __future__ import annotations

import json
from datetime import date, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import hash_password
from app.db.models import (
    ChatMessage,
    Customer,
    DailyMetric,
    FinanceInput,
    Product,
    Sale,
    StockMovement,
    Store,
    User,
)
from app.engine.formulas import customer_tier

DEMO_PRODUCTS = [
    {
        "sku": "SKU-101",
        "name": "Pure Linen Festive Shirt (Saffron)",
        "category": "Men Shirts",
        "stock": 68,
        "cost": 850,
        "price": 1699,
        "days_unsold": 6,
        "velocity": "Fast Moving",
        "discount_pct": 0,
        "discount_applied": False,
        "reorder_level": 80,
        "supplier": "Linen House, Hyderabad",
    },
    {
        "sku": "SKU-102",
        "name": "Indigo Block Print Kurta",
        "category": "Ethnic Festive",
        "stock": 54,
        "cost": 1100,
        "price": 2199,
        "days_unsold": 11,
        "velocity": "Fast Moving",
        "discount_pct": 0,
        "discount_applied": False,
        "reorder_level": 60,
        "supplier": "Indigo Weaves, Jaipur",
    },
    {
        "sku": "SKU-103",
        "name": "Royal Zari Embroidered Silk Kurta",
        "category": "Ethnic Festive",
        "stock": 82,
        "cost": 1450,
        "price": 2999,
        "days_unsold": 49,
        "velocity": "Slow Festival Stock",
        "discount_pct": 20,
        "discount_applied": False,
        "reorder_level": 25,
        "supplier": "Banaras Silk Co.",
    },
    {
        "sku": "SKU-104",
        "name": "Handloom Cotton Casual Checks Shirt",
        "category": "Men Shirts",
        "stock": 95,
        "cost": 620,
        "price": 1299,
        "days_unsold": 9,
        "velocity": "Fast Moving",
        "discount_pct": 0,
        "discount_applied": False,
        "reorder_level": 30,
        "supplier": "Handloom Cluster, Warangal",
    },
    {
        "sku": "SKU-105",
        "name": "Velvet Wedding Bandhgala Jacket",
        "category": "Ethnic Festive",
        "stock": 44,
        "cost": 2400,
        "price": 4999,
        "days_unsold": 64,
        "velocity": "Dead Stock Alert",
        "discount_pct": 25,
        "discount_applied": False,
        "reorder_level": 20,
        "supplier": "Velvet Craft, Delhi",
    },
    {
        "sku": "SKU-106",
        "name": "Chanderi Silk Dupatta & Kurti Set",
        "category": "Women Ethnic",
        "stock": 69,
        "cost": 1300,
        "price": 2599,
        "days_unsold": 42,
        "velocity": "Slow Festival Stock",
        "discount_pct": 15,
        "discount_applied": False,
        "reorder_level": 25,
        "supplier": "Chanderi Looms, MP",
    },
]

DEMO_CUSTOMERS = [
    {"name": "Rajesh Sharma", "phone": "+91 98480 33219", "visits": 11, "total_spend": 38450, "last_item": "Pure Linen Festive Shirt (Saffron)", "rating": 5},
    {"name": "Ananya Deshmukh", "phone": "+91 99891 44102", "visits": 8, "total_spend": 27900, "last_item": "Chanderi Silk Dupatta & Kurti Set", "rating": 5},
    {"name": "Srinivas Reddy", "phone": "+91 98490 77123", "visits": 7, "total_spend": 21400, "last_item": "Handloom Cotton Casual Checks Shirt", "rating": 5},
    {"name": "Mohammed Zaid", "phone": "+91 97012 88541", "visits": 5, "total_spend": 14850, "last_item": "Indigo Block Print Kurta", "rating": 4},
    {"name": "Meenakshi Iyer", "phone": "+91 94401 66290", "visits": 4, "total_spend": 11990, "last_item": "Royal Zari Embroidered Silk Kurta", "rating": 5},
]

# (customer, phone, sku, qty, minutes_ago, rating, source)
DEMO_SALES = [
    ("Rajesh Sharma", "+91 98480 33219", "SKU-101", 2, 14, 5, "BGrow POS"),
    ("Ananya Deshmukh", "+91 99891 44102", "SKU-106", 1, 38, 5, "Vyapar Sync"),
    ("Mohammed Zaid", "+91 97012 88541", "SKU-102", 1, 65, 4, "BGrow POS"),
    ("Srinivas Reddy", "+91 98490 77123", "SKU-104", 3, 120, 5, "Tally Sync"),
    ("Priya Menon", "+91 98480 11223", "SKU-101", 2, 150, 5, "BGrow POS"),
    ("Karthik Rao", "+91 99630 22110", "SKU-106", 1, 180, 4, "Shopify / Zoho"),
    ("Lakshmi Devi", "+91 94401 88990", "SKU-102", 2, 210, 5, "BGrow POS"),
    ("Vikramaditya Rao", "+91 98482 11900", "SKU-103", 1, 240, 4, "Vyapar Sync"),
]

LAST_6_DAYS_SALES = [21200, 23400, 19800, 25900, 27100, 26400]


def _welcome_message(store_name: str) -> tuple[str, str]:
    content = (
        f"Namaste! I am your **BGrow AI Copilot** — live-synced with **{store_name}**'s "
        "POS counter, inventory velocity, and financial structure.\n\n"
        "Ask anything, or tap a quick prompt below."
    )
    actions = [
        {"label": "View 30-Day Forecast", "route": "/overview"},
        {"label": "Open POS Counter", "route": "/pos"},
    ]
    return content, json.dumps(actions)


async def seed_store(db: AsyncSession, store: Store) -> None:
    """Populate a store with the demo catalogue/CRM/history. Safe to re-run."""
    existing = await db.scalar(select(Product.id).where(Product.store_id == store.id).limit(1))
    if existing is not None:
        return

    products: dict[str, Product] = {}
    for spec in DEMO_PRODUCTS:
        product = Product(store_id=store.id, **spec)
        db.add(product)
        products[spec["sku"]] = product

    customers: dict[str, Customer] = {}
    for spec in DEMO_CUSTOMERS:
        customer = Customer(store_id=store.id, tier=customer_tier(spec["visits"]), **spec)
        db.add(customer)
        customers[spec["name"]] = customer

    await db.flush()

    now = datetime.utcnow()
    sold_by_sku: dict[str, int] = {}
    for _, _, sku, qty, _, _, _ in DEMO_SALES:
        sold_by_sku[sku] = sold_by_sku.get(sku, 0) + qty

    # Opening receipt = current on-hand + everything sold in the demo window, so the
    # movement ledger reconciles exactly with Product.stock.
    for sku, product in products.items():
        db.add(
            StockMovement(
                store_id=store.id,
                product_id=product.id,
                kind="opening",
                qty=product.stock + sold_by_sku.get(sku, 0),
                unit_cost=product.cost,
                note="Opening stock",
                reference="demo-seed",
                created_at=now - timedelta(days=30),
            )
        )

    for name, phone, sku, qty, minutes_ago, rating, source in DEMO_SALES:
        product = products[sku]
        amount = product.price * qty
        sale = Sale(
            store_id=store.id,
            customer_id=customers[name].id if name in customers else None,
            product_id=product.id,
            customer_name=name,
            customer_phone=phone,
            item_name=product.name,
            qty=qty,
            amount=amount,
            profit=(product.price - product.cost) * qty,
            rating=rating,
            source=source,
            payment_mode="UPI / QR",
            created_at=now - timedelta(minutes=minutes_ago),
        )
        db.add(sale)
        await db.flush()
        db.add(
            StockMovement(
                store_id=store.id,
                product_id=product.id,
                kind="sale",
                qty=-qty,
                unit_cost=product.cost,
                note=f"Sold to {name}",
                reference=f"sale:{sale.id}",
                created_at=sale.created_at,
            )
        )

    # History: one metric per day already elapsed this month (today is live).
    today = date.today()
    month_start = today.replace(day=1)
    elapsed_days = (today - month_start).days
    for index in range(elapsed_days):
        day = month_start + timedelta(days=index)
        if index >= elapsed_days - len(LAST_6_DAYS_SALES):
            sales_value = LAST_6_DAYS_SALES[index - (elapsed_days - len(LAST_6_DAYS_SALES))]
        else:
            sales_value = 47000 + (day.day % 5) * 700
        db.add(
            DailyMetric(
                store_id=store.id,
                date=day,
                sales=float(sales_value),
                profit=round(sales_value * store.avg_gross_margin - store.fixed_daily_overhead, 2),
                tx_count=18 + day.day % 6,
            )
        )

    # Today's metric (keeps historical totals correct once the day rolls over).
    today_sales_total = sum(
        products[sku].price * qty for _, _, sku, qty, _, _, _ in DEMO_SALES
    )
    today_profit_total = sum(
        (products[sku].price - products[sku].cost) * qty
        for _, _, sku, qty, _, _, _ in DEMO_SALES
    )
    db.add(
        DailyMetric(
            store_id=store.id,
            date=today,
            sales=round(float(today_sales_total), 2),
            profit=round(float(today_profit_total), 2),
            tx_count=len(DEMO_SALES),
        )
    )

    db.add(
        FinanceInput(
            store_id=store.id,
            past_rev=620000,
            past_margin=19,
            past_debt=450000,
            present_margin=28,
            debt_rate=18.5,
        )
    )

    content, actions = _welcome_message(store.name)
    db.add(ChatMessage(store_id=store.id, role="assistant", content=content, actions_json=actions))


async def ensure_demo_user(db: AsyncSession) -> None:
    existing = await db.scalar(select(User).where(User.email == settings.DEMO_EMAIL))
    if existing is not None:
        return

    user = User(
        email=settings.DEMO_EMAIL,
        name="RoopSangam Owner",
        password_hash=hash_password(settings.DEMO_PASSWORD),
    )
    db.add(user)
    await db.flush()

    store = Store(
        user_id=user.id,
        name="RoopSangam Lifestyle",
        city="Hyderabad",
        state="Telangana",
        area_type="tier-1",
        gst_verified=True,
        monthly_goal=750000,
        daily_target=25000,
        avg_gross_margin=0.403,
        fixed_daily_overhead=1800,
    )
    db.add(store)
    await db.flush()

    await seed_store(db, store)
    await db.commit()
