"""Universal file ingestion — CSV / XLSX / JSON / TXT / PDF bill imports.

Supports the "pull Vyapar / Tally bills" flow without paid APIs: merchants export
their bills from those apps and upload them here. Unknown products are skipped and
reported back rather than silently invented.
"""
from __future__ import annotations

import csv
import io
import json
import re
from pathlib import Path
from typing import Optional

from openpyxl import load_workbook
from pypdf import PdfReader
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Product, Store
from app.services.sales import StockError, record_sale

SUPPORTED_EXTENSIONS = {".csv", ".txt", ".json", ".xlsx", ".xlsm", ".pdf"}

_ALIASES: dict[str, set[str]] = {
    "customer": {"customer", "name", "customer name", "buyer", "buyer name", "party"},
    "phone": {"phone", "mobile", "contact", "customer phone", "phone number", "mobile number"},
    "item": {"item", "product", "item name", "product name", "description", "particulars"},
    "qty": {"qty", "quantity", "units", "pieces", "nos"},
    "amount": {"amount", "total", "bill amount", "value", "net amount", "total amount"},
    "rating": {"rating", "stars", "score"},
    "source": {"source", "channel", "app", "platform"},
}


def _normalize_key(key: str) -> str:
    return re.sub(r"\s+", " ", str(key).strip().lower())


def _map_headers(headers: list[str]) -> dict[str, str]:
    mapping: dict[str, str] = {}
    for header in headers:
        normalized = _normalize_key(header)
        for canonical, aliases in _ALIASES.items():
            if normalized in aliases:
                mapping[header] = canonical
                break
    return mapping


def _to_float(value) -> Optional[float]:
    if value is None or value == "":
        return None
    cleaned = re.sub(r"[^\d.\-]", "", str(value).replace(",", ""))
    try:
        return float(cleaned)
    except ValueError:
        return None


def _parse_csv(content: bytes) -> list[dict]:
    text: Optional[str] = None
    for encoding in ("utf-8-sig", "utf-8", "cp1252"):
        try:
            text = content.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        raise ValueError("Could not decode the file. Save it as UTF-8 CSV and retry.")

    sample = text[:4096]
    delimiter = ","
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t|")
        delimiter = dialect.delimiter
    except csv.Error:
        pass

    reader = csv.DictReader(io.StringIO(text), delimiter=delimiter)
    if not reader.fieldnames:
        return []
    mapping = _map_headers(list(reader.fieldnames))
    rows: list[dict] = []
    for raw in reader:
        row = {canonical: raw.get(header) for header, canonical in mapping.items()}
        if any(value not in (None, "") for value in row.values()):
            rows.append(row)
    return rows


def _parse_xlsx(content: bytes) -> list[dict]:
    workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    sheet = workbook.active
    rows_iter = sheet.iter_rows(values_only=True)
    try:
        header_row = next(rows_iter)
    except StopIteration:
        return []
    headers = [str(cell) if cell is not None else "" for cell in header_row]
    mapping = {index: canonical for index, canonical in (
        (i, _map_headers([header]).get(header)) for i, header in enumerate(headers)
    ) if canonical}
    if not mapping:
        return []
    rows: list[dict] = []
    for values in rows_iter:
        if values is None:
            continue
        row = {canonical: (values[index] if index < len(values) else None) for index, canonical in mapping.items()}
        if any(value not in (None, "") for value in row.values()):
            rows.append(row)
    return rows


def _parse_json(content: bytes) -> list[dict]:
    payload = json.loads(content.decode("utf-8-sig"))
    if isinstance(payload, dict):
        payload = payload.get("sales") or payload.get("rows") or payload.get("data") or []
    if not isinstance(payload, list):
        return []
    rows: list[dict] = []
    for item in payload:
        if not isinstance(item, dict):
            continue
        mapped = {_ALIASES_canonical(key): value for key, value in item.items()}
        if any(value not in (None, "") for value in mapped.values()):
            rows.append(mapped)
    return rows


def _ALIASES_canonical(key: str) -> str:
    normalized = _normalize_key(key)
    for canonical, aliases in _ALIASES.items():
        if normalized in aliases or normalized == canonical:
            return canonical
    return normalized


_PDF_LINE = re.compile(
    r"^(?P<item>.+?)\s+(?P<qty>\d+)\s*(?:x|X)?\s*(?:₹|Rs\.?)?\s*(?P<amount>[\d,]+(?:\.\d+)?)$"
)


def _parse_pdf(content: bytes) -> list[dict]:
    reader = PdfReader(io.BytesIO(content))
    rows: list[dict] = []
    for page in reader.pages:
        text = page.extract_text() or ""
        for line in text.splitlines():
            line = line.strip()
            match = _PDF_LINE.match(line)
            if match:
                rows.append(
                    {
                        "item": match.group("item"),
                        "qty": match.group("qty"),
                        "amount": match.group("amount"),
                    }
                )
    return rows


def parse_rows(filename: str, content: bytes) -> list[dict]:
    extension = Path(filename).suffix.lower()
    if extension not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type '{extension}'. Use CSV, XLSX, JSON, TXT or PDF."
        )
    if extension in (".csv", ".txt"):
        return _parse_csv(content)
    if extension in (".xlsx", ".xlsm"):
        return _parse_xlsx(content)
    if extension == ".json":
        return _parse_json(content)
    return _parse_pdf(content)


async def apply_rows(db: AsyncSession, store: Store, rows: list[dict]) -> dict:
    products = (await db.scalars(select(Product).where(Product.store_id == store.id))).all()
    by_name = {product.name.lower(): product for product in products}
    by_sku = {product.sku.lower(): product for product in products}

    imported = 0
    skipped = 0
    errors: list[str] = []

    for index, row in enumerate(rows, start=1):
        item = str(row.get("item") or "").strip()
        if not item:
            skipped += 1
            errors.append(f"Row {index}: missing product name.")
            continue
        product = by_name.get(item.lower()) or by_sku.get(item.lower())
        if product is None:
            skipped += 1
            errors.append(f"Row {index}: unknown product '{item}'.")
            continue

        qty = max(1, int(_to_float(row.get("qty")) or 1))
        amount = _to_float(row.get("amount"))
        rating_raw = _to_float(row.get("rating"))
        rating = int(min(5, max(1, round(rating_raw)))) if rating_raw else 5
        customer = str(row.get("customer") or "Walk-in Customer").strip() or "Walk-in Customer"
        phone = str(row.get("phone") or "").strip()
        source = str(row.get("source") or "Imported Bills").strip() or "Imported Bills"

        try:
            await record_sale(
                db,
                store,
                customer_name=customer,
                customer_phone=phone,
                product=product,
                qty=qty,
                rating=rating,
                source=source,
                payment_mode="UPI / QR",
                amount_override=amount,
            )
            imported += 1
        except StockError as exc:
            skipped += 1
            errors.append(f"Row {index}: {exc}")

    return {"imported": imported, "skipped": skipped, "errors": errors[:10], "total_rows": len(rows)}
