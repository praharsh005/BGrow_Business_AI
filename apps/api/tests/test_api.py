"""End-to-end API tests against a throwaway SQLite database."""
import os
import sqlite3
import tempfile
import uuid
from pathlib import Path

_DB_PATH = Path(tempfile.gettempdir()) / f"bgrow_api_test_{os.getpid()}.db"
if _DB_PATH.exists():
    _DB_PATH.unlink()

os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_DB_PATH.as_posix()}"
os.environ["JWT_SECRET"] = "test-secret-key"
os.environ["RATE_LIMIT_CHAT"] = "1000"
os.environ["RATE_LIMIT_UPLOAD"] = "1000"

import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="module")
def auth(client):
    email = f"tester-{uuid.uuid4().hex[:8]}@bgrow.test"
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "name": "Test Merchant",
            "password": "secret123",
            "store_name": "Test Store",
            "seed_demo": True,
        },
    )
    assert response.status_code == 201, response.text
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert "Advisory Notice" in body["disclaimer"]


def test_demo_account_is_seeded(client):
    response = client.post(
        "/api/v1/auth/login", json={"email": "demo@bgrow.in", "password": "demo1234"}
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["user"]["store"]["name"] == "RoopSangam Lifestyle"
    assert payload["user"]["store"]["monthly_goal"] == 750000


def test_overview_requires_authentication(client):
    response = client.get("/api/v1/overview")
    assert response.status_code == 401


def test_register_returns_user_and_store(client, auth):
    response = client.get("/api/v1/auth/me", headers=auth)
    assert response.status_code == 200
    body = response.json()
    assert body["name"] == "Test Merchant"
    assert body["store"]["name"] == "Test Store"


def test_overview_payload_shape(client, auth):
    response = client.get("/api/v1/overview", headers=auth)
    assert response.status_code == 200
    body = response.json()
    assert set(body["kpis"].keys()) >= {
        "daily_sales",
        "daily_profit",
        "stock_units",
        "rating",
        "slow_count",
    }
    assert len(body["sales_series"]["labels"]) == 7
    assert len(body["sales_series"]["sales"]) == 7
    assert len(body["trajectory"]["labels"]) == 8
    assert body["forecast"]["status"] in {"ON TRACK", "PACE GAP", "LOSS RISK"}
    assert body["disclaimer"].startswith("Advisory Notice")


def test_overview_simulation_parameter(client, auth):
    response = client.get("/api/v1/overview?daily_run_rate=50000", headers=auth)
    assert response.status_code == 200
    body = response.json()
    assert body["forecast"]["daily_run_rate"] == 50000


def test_inventory_and_discount_flow(client, auth):
    response = client.get("/api/v1/inventory", headers=auth)
    assert response.status_code == 200
    products = response.json()
    assert len(products) == 6
    slow = [p for p in products if p["discount_pct"] > 0]
    assert len(slow) == 3

    target = slow[0]
    response = client.post(f"/api/v1/inventory/{target['id']}/discount", headers=auth)
    assert response.status_code == 200
    updated = response.json()
    assert updated["discount_applied"] is True
    assert updated["price"] <= target["price"]


def test_pos_sale_updates_stock_and_ledger(client, auth):
    products = client.get("/api/v1/inventory", headers=auth).json()
    product = products[0]
    before_stock = product["stock"]

    response = client.post(
        "/api/v1/pos/sales",
        headers=auth,
        json={
            "customer_name": "API Buyer",
            "customer_phone": "+91 90000 00001",
            "product_id": product["id"],
            "qty": 2,
            "rating": 5,
            "payment_mode": "UPI / QR",
        },
    )
    assert response.status_code == 200, response.text
    sale = response.json()
    assert sale["amount"] == product["price"] * 2

    after = client.get("/api/v1/inventory", headers=auth).json()
    after_stock = next(p["stock"] for p in after if p["id"] == product["id"])
    assert after_stock == before_stock - 2

    ledger = client.get("/api/v1/pos/ledger", headers=auth).json()
    assert ledger[0]["customer_name"] == "API Buyer"


def test_sale_rejects_insufficient_stock(client, auth):
    response = client.post(
        "/api/v1/pos/sales",
        headers=auth,
        json={
            "customer_name": "Oversized Order",
            "product_id": 1,
            "qty": 50,
            "rating": 5,
        },
    )
    assert response.status_code in (409, 404)


def test_connectors_and_demo_sync(client, auth):
    connectors = client.get("/api/v1/pos/connectors", headers=auth)
    assert connectors.status_code == 200
    assert len(connectors.json()["connectors"]) == 3

    response = client.post("/api/v1/pos/sync", headers=auth)
    assert response.status_code == 200, response.text
    assert response.json()["source"] in {"Vyapar Sync", "Tally Sync", "Shopify / Zoho"}


def test_bill_import_csv(client, auth):
    csv_content = (
        "customer,phone,item,qty,amount\n"
        "Import Buyer,+91 98888 77777,Pure Linen Festive Shirt (Saffron),1,1699\n"
    )
    response = client.post(
        "/api/v1/pos/import",
        headers=auth,
        files={"file": ("bills.csv", csv_content, "text/csv")},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["imported"] == 1
    assert body["skipped"] == 0


def test_bill_import_rejects_unknown_extension(client, auth):
    response = client.post(
        "/api/v1/pos/import",
        headers=auth,
        files={"file": ("bills.exe", b"binary", "application/octet-stream")},
    )
    assert response.status_code == 400


def test_finance_health_and_inputs(client, auth):
    response = client.get("/api/v1/finance/health", headers=auth)
    assert response.status_code == 200
    body = response.json()
    assert 0 < body["health_score"] <= 100
    assert body["structure"]["restock"] >= 0
    assert body["refinance"]["annual_savings"] >= 0

    update = client.put(
        "/api/v1/finance/inputs",
        headers=auth,
        json={
            "past_rev": 600000,
            "past_margin": 18,
            "past_debt": 300000,
            "present_margin": 26,
            "debt_rate": 18,
            "manual_override": True,
            "present_rev": 900000,
        },
    )
    assert update.status_code == 200
    assert update.json()["present_rev"] == 900000


def test_new_venture_pricing_endpoint(client):
    response = client.post(
        "/api/v1/finance/pricing",
        json={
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
    )
    assert response.status_code == 200
    body = response.json()
    assert body["optimal_price"] == 900
    assert body["break_even_units"] == 235


def test_schemes_and_dossier(client, auth):
    response = client.get("/api/v1/schemes", headers=auth)
    assert response.status_code == 200
    schemes = response.json()
    assert len(schemes) == 4
    assert all(70 <= scheme["match_score"] <= 99 for scheme in schemes)

    dossier = client.get("/api/v1/schemes/mudra-tarun/dossier", headers=auth)
    assert dossier.status_code == 200
    assert dossier.json()["merchant"]["name"] == "Test Store"

    packet = client.post("/api/v1/schemes/mudra-tarun/packet?format=pdf", headers=auth)
    assert packet.status_code == 200
    assert packet.content.startswith(b"%PDF")

    # The web client downloads packets with a GET; both verbs must return the same file.
    packet_get = client.get("/api/v1/schemes/mudra-tarun/packet?format=txt", headers=auth)
    assert packet_get.status_code == 200
    assert b"Advisory Notice" in packet_get.content


def test_customers_and_sentiment(client, auth):
    customers = client.get("/api/v1/customers", headers=auth)
    assert customers.status_code == 200
    assert len(customers.json()) >= 5

    sentiment = client.get("/api/v1/customers/sentiment", headers=auth)
    assert sentiment.status_code == 200
    assert sentiment.json()["rating"] >= 0
    assert len(sentiment.json()["reviews"]) > 0

    first = customers.json()[0]
    offer = client.post(f"/api/v1/customers/{first['id']}/offer", headers=auth)
    assert offer.status_code == 200
    assert offer.json()["sent"] is True


def test_copilot_falls_back_to_rules_without_keys(client, auth):
    response = client.post(
        "/api/v1/copilot/chat",
        headers=auth,
        json={"message": "How is my monthly revenue looking and which stock is slow?"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["provider"] == "rules"
    assert "Advisory Notice" in body["reply"]
    assert isinstance(body["actions"], list) and body["actions"]

    dead = client.post(
        "/api/v1/copilot/chat",
        headers=auth,
        json={"message": "Which dead stock needs a festival discount right now?"},
    )
    assert dead.status_code == 200
    reply = dead.json()["reply"]
    assert "trapped" in reply
    # Rupee amounts must render as whole grouped integers, never "645,205.0".
    assert ".0 trapped" not in reply
    assert ".0 " not in reply

    history = client.get("/api/v1/copilot/history", headers=auth)
    assert history.status_code == 200
    assert len(history.json()["messages"]) >= 2

    transcript = client.get("/api/v1/copilot/export?format=txt", headers=auth)
    assert transcript.status_code == 200
    assert b"BGrow AI Copilot Transcript" in transcript.content


def test_export_report_all_formats(client, auth):
    for fmt, signature in (
        ("pdf", b"%PDF"),
        ("xlsx", b"PK"),
        ("docx", b"PK"),
    ):
        response = client.get(f"/api/v1/documents/report?format={fmt}", headers=auth)
        assert response.status_code == 200, f"{fmt}: {response.text[:200]}"
        assert response.content.startswith(signature), fmt

    csv_response = client.get("/api/v1/documents/report?format=csv", headers=auth)
    assert csv_response.status_code == 200
    assert "Disclaimer" in csv_response.text

    json_response = client.get("/api/v1/documents/report?format=json", headers=auth)
    assert json_response.status_code == 200
    payload = json_response.json()
    assert payload["disclaimer"].startswith("Advisory Notice")
    assert payload["store"]["name"] == "Test Store"


def test_legacy_financial_summary(client):
    response = client.post(
        "/api/financial-summary",
        json={
            "business_type": "retail",
            "location_city": "Hyderabad",
            "location_state": "Telangana",
            "location_postal_code": "500001",
            "location_area_type": "tier-1",
            "available_capital": 500000,
            "expected_monthly_expenses": 60000,
            "expected_sales_revenue": 90000,
            "business_experience_years": 2,
            "number_of_employees": 3,
            "business_goals": "Open a retail store",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["break_even_sales"] == 200000  # 60000 / 30%
    assert body["capex_allocation"] == 250000
    assert "Advisory Notice" in body["disclaimer"]


def test_account_deletion_requires_password_and_erases_data(client):
    email = f"erase-{uuid.uuid4().hex[:8]}@bgrow.test"
    created = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "name": "Erasable Merchant",
            "password": "erasepass1",
            "store_name": "Erasable Store",
            "seed_demo": False,
        },
    )
    assert created.status_code == 201, created.text
    headers = {"Authorization": f"Bearer {created.json()['access_token']}"}

    wrong = client.request(
        "DELETE", "/api/v1/auth/me", headers=headers, json={"password": "not-my-password"}
    )
    assert wrong.status_code == 403
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 200

    erased = client.request(
        "DELETE", "/api/v1/auth/me", headers=headers, json={"password": "erasepass1"}
    )
    assert erased.status_code == 204

    # Token is dead, credentials are gone, and the user cannot sign back in.
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401
    assert (
        client.post(
            "/api/v1/auth/login", json={"email": email, "password": "erasepass1"}
        ).status_code
        == 401
    )


def test_chat_retention_prunes_expired_messages(client, auth):
    me = client.get("/api/v1/auth/me", headers=auth).json()
    store_id = me["store"]["id"]

    client.post(
        "/api/v1/copilot/chat", headers=auth, json={"message": "retention probe"}
    )
    with sqlite3.connect(_DB_PATH) as conn:
        conn.execute(
            "UPDATE chat_messages SET created_at = '2020-01-01 00:00:00.000000' "
            "WHERE store_id = ?",
            (store_id,),
        )
        conn.commit()

    client.post(
        "/api/v1/copilot/chat", headers=auth, json={"message": "retention probe again"}
    )
    messages = client.get("/api/v1/copilot/history", headers=auth).json()["messages"]
    assert len(messages) == 2
    assert all(message["content"] != "retention probe" for message in messages)


# --------------------------------------------------------------------------- #
# Inventory management: products, stock receipts, movement ledger, alerts
# --------------------------------------------------------------------------- #
def _new_sku(prefix: str = "TST") -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8].upper()}"


def _create_product(client, auth, **overrides) -> dict:
    payload = {
        "name": overrides.pop("name", "Test Cotton Shirt"),
        "sku": overrides.pop("sku", _new_sku()),
        "category": overrides.pop("category", "Test Category"),
        "stock": overrides.pop("stock", 10),
        "cost": overrides.pop("cost", 100.0),
        "price": overrides.pop("price", 250.0),
        "reorder_level": overrides.pop("reorder_level", 5),
        "supplier": overrides.pop("supplier", "Test Supplier"),
        **overrides,
    }
    response = client.post("/api/v1/inventory", headers=auth, json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def _inventory_entry(client, auth, product_id: int) -> dict:
    rows = client.get("/api/v1/inventory", headers=auth).json()
    return next(row for row in rows if row["id"] == product_id)


def test_create_product_records_opening_stock(client, auth):
    product = _create_product(client, auth, stock=12, cost=100, price=200, reorder_level=15)

    assert product["stock"] == 12
    assert product["stock_value"] == 1200
    assert product["stock_status"] == "low"  # 12 <= reorder level 15
    assert product["suggested_reorder"] == 3  # refill to the reorder floor

    listed = _inventory_entry(client, auth, product["id"])
    assert listed["sku"] == product["sku"]
    assert listed["is_active"] is True

    movements = client.get(
        f"/api/v1/inventory/{product['id']}/movements", headers=auth
    ).json()
    assert len(movements) == 1
    assert movements[0]["kind"] == "opening"
    assert movements[0]["qty"] == 12


def test_duplicate_sku_is_rejected(client, auth):
    sku = _new_sku("DUP")
    _create_product(client, auth, sku=sku)

    duplicate = client.post(
        "/api/v1/inventory",
        headers=auth,
        json={"name": "Another shirt", "sku": sku.lower(), "price": 100},
    )
    assert duplicate.status_code == 409

    # A demo SKU is also protected from reuse.
    demo_duplicate = client.post(
        "/api/v1/inventory",
        headers=auth,
        json={"name": "Clashing demo SKU", "sku": "SKU-101", "price": 100},
    )
    assert demo_duplicate.status_code == 409


def test_update_product_fields(client, auth):
    product = _create_product(client, auth)

    updated = client.put(
        f"/api/v1/inventory/{product['id']}",
        headers=auth,
        json={"price": 399, "reorder_level": 20, "supplier": "New Supplier"},
    )
    assert updated.status_code == 200, updated.text
    body = updated.json()
    assert body["price"] == 399
    assert body["reorder_level"] == 20
    assert body["supplier"] == "New Supplier"
    # Stock edits are deliberately not accepted here.
    assert body["stock"] == product["stock"]

    clash = client.put(
        f"/api/v1/inventory/{product['id']}", headers=auth, json={"sku": "SKU-101"}
    )
    assert clash.status_code == 409


def test_stock_receipts_use_weighted_average_cost(client, auth):
    product = _create_product(client, auth, stock=10, cost=100, price=300, reorder_level=5)

    receipt = client.post(
        f"/api/v1/inventory/{product['id']}/stock",
        headers=auth,
        json={"quantity": 10, "unit_cost": 200, "note": "Diwali purchase"},
    )
    assert receipt.status_code == 201, receipt.text
    movement = receipt.json()
    assert movement["kind"] == "restock"
    assert movement["qty"] == 10
    assert movement["unit_cost"] == 150.0

    listed = _inventory_entry(client, auth, product["id"])
    assert listed["stock"] == 20
    assert listed["cost"] == 150.0  # moving average, not a plain overwrite

    adjustment = client.post(
        f"/api/v1/inventory/{product['id']}/stock",
        headers=auth,
        json={"quantity": -5, "movement_type": "adjustment", "note": "Damaged"},
    )
    assert adjustment.status_code == 201
    assert _inventory_entry(client, auth, product["id"])["stock"] == 15

    too_much = client.post(
        f"/api/v1/inventory/{product['id']}/stock",
        headers=auth,
        json={"quantity": -100, "movement_type": "adjustment"},
    )
    assert too_much.status_code == 409

    bad_receipt = client.post(
        f"/api/v1/inventory/{product['id']}/stock",
        headers=auth,
        json={"quantity": 0},
    )
    assert bad_receipt.status_code == 422


def test_pos_sale_updates_sold_analytics_and_ledger(client, auth):
    product = _create_product(client, auth, stock=5, cost=100, price=250, reorder_level=2)

    sale = client.post(
        "/api/v1/pos/sales",
        headers=auth,
        json={
            "customer_name": "Analytics Buyer",
            "customer_phone": "+91 90000 00001",
            "product_id": product["id"],
            "qty": 2,
            "rating": 5,
            "payment_mode": "UPI / QR",
        },
    )
    assert sale.status_code == 200, sale.text

    listed = _inventory_entry(client, auth, product["id"])
    assert listed["stock"] == 3
    assert listed["sold_units"] == 2
    assert listed["sold_units_30d"] == 2
    assert listed["revenue_30d"] == 500
    assert listed["profit_30d"] == 300

    movements = client.get(
        f"/api/v1/inventory/{product['id']}/movements", headers=auth
    ).json()
    sale_movements = [m for m in movements if m["kind"] == "sale"]
    assert len(sale_movements) == 1
    assert sale_movements[0]["qty"] == -2


def test_restock_alerts_track_out_and_low_stock(client, auth):
    out_product = _create_product(client, auth, stock=0, reorder_level=5)
    low_product = _create_product(client, auth, stock=3, reorder_level=5)

    alerts = client.get("/api/v1/inventory/alerts", headers=auth).json()
    alert_ids = {row["id"] for row in alerts["alert_products"]}
    assert out_product["id"] in alert_ids
    assert low_product["id"] in alert_ids
    assert alerts["out_of_stock_count"] >= 1
    assert alerts["low_stock_count"] >= 1

    out_row = next(row for row in alerts["alert_products"] if row["id"] == out_product["id"])
    assert out_row["stock_status"] == "out"
    assert out_row["suggested_reorder"] >= 5

    receipt = client.post(
        f"/api/v1/inventory/{out_product['id']}/stock",
        headers=auth,
        json={"quantity": 20, "unit_cost": 100},
    )
    assert receipt.status_code == 201

    refreshed = client.get("/api/v1/inventory/alerts", headers=auth).json()
    assert out_product["id"] not in {row["id"] for row in refreshed["alert_products"]}

    # Filter views are exposed for the UI.
    out_view = client.get("/api/v1/inventory?filter=out", headers=auth).json()
    assert all(row["stock_status"] == "out" for row in out_view)
    low_view = client.get("/api/v1/inventory?filter=low", headers=auth).json()
    assert all(row["stock_status"] == "low" for row in low_view)


def test_archive_sold_product_preserves_history(client, auth):
    product = _create_product(client, auth, stock=4, cost=50, price=120)

    sale = client.post(
        "/api/v1/pos/sales",
        headers=auth,
        json={
            "customer_name": "Archive Buyer",
            "customer_phone": "+91 90000 00002",
            "product_id": product["id"],
            "qty": 1,
        },
    )
    assert sale.status_code == 200, sale.text

    deleted = client.delete(f"/api/v1/inventory/{product['id']}", headers=auth)
    assert deleted.status_code == 200
    assert deleted.json()["archived"] is True

    active_ids = {
        row["id"] for row in client.get("/api/v1/inventory", headers=auth).json()
    }
    assert product["id"] not in active_ids

    archived_ids = {
        row["id"]
        for row in client.get("/api/v1/inventory?filter=archived", headers=auth).json()
    }
    assert product["id"] in archived_ids

    ledger = client.get("/api/v1/pos/ledger", headers=auth).json()
    assert any(row["item_name"] == product["name"] for row in ledger)

    blocked = client.post(
        f"/api/v1/inventory/{product['id']}/stock",
        headers=auth,
        json={"quantity": 5},
    )
    assert blocked.status_code == 409


def test_delete_unsold_product_removes_it(client, auth):
    product = _create_product(client, auth, stock=0)

    deleted = client.delete(f"/api/v1/inventory/{product['id']}", headers=auth)
    assert deleted.status_code == 200
    assert deleted.json() == {
        "deleted": True,
        "archived": False,
        "message": "Product deleted.",
    }

    ids = {row["id"] for row in client.get("/api/v1/inventory", headers=auth).json()}
    assert product["id"] not in ids
    assert (
        client.get(
            f"/api/v1/inventory/{product['id']}/movements", headers=auth
        ).status_code
        == 404
    )
