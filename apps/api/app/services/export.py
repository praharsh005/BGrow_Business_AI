"""Universal export pipeline — PDF, DOCX, XLSX, CSV, JSON, TXT.

Every generated document embeds the advisory disclaimer and the same numbers the
dashboard renders (parity tests in tests/test_exports.py).
"""
from __future__ import annotations

import csv
import io
import json
from datetime import datetime
from typing import Iterable

from docx import Document as DocxDocument
from fpdf import FPDF
from openpyxl import Workbook

from app.core.config import DISCLAIMER

MEDIA_TYPES = {
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "csv": "text/csv",
    "json": "application/json",
    "txt": "text/plain",
}

_PDF_TRANSLATION = str.maketrans(
    {
        "₹": "Rs. ",
        "—": "-",
        "–": "-",
        "“": '"',
        "”": '"',
        "’": "'",
        "…": "...",
        "★": "*",
        "→": "->",
    }
)


def _pdf_safe(text: str) -> str:
    return text.translate(_PDF_TRANSLATION).encode("latin-1", "replace").decode("latin-1")


def _now_label() -> str:
    return datetime.now().strftime("%d %b %Y, %I:%M %p")


# --------------------------------------------------------------------------- #
# Report
# --------------------------------------------------------------------------- #
def build_report_data(store, overview: dict, finance: dict, health: int, growth_pct: float) -> dict:
    kpis = overview["kpis"]
    forecast = overview["forecast"]
    return {
        "title": f"BGrow Business Report — {store.name}",
        "generated_at": _now_label(),
        "store": {
            "name": store.name,
            "location": f"{store.city}, {store.state} ({store.area_type})",
            "monthly_goal": store.monthly_goal,
            "daily_target": store.daily_target,
        },
        "sections": [
            {
                "section": "Today",
                "rows": [
                    ("Sales", kpis["daily_sales"]),
                    ("Net profit", kpis["daily_profit"]),
                    ("Net margin %", kpis["daily_margin_pct"]),
                    ("Bills", kpis["tx_count"]),
                ],
            },
            {
                "section": "Month projection",
                "rows": [
                    ("Month-to-date", forecast["monthly_to_date"]),
                    ("Projected revenue", forecast["projected_revenue"]),
                    ("Projected profit", forecast["projected_profit"]),
                    ("Pace vs goal %", forecast["pace_pct"]),
                    ("Status", forecast["status"]),
                ],
            },
            {
                "section": "Inventory",
                "rows": [
                    ("Units in stock", kpis["stock_units"]),
                    ("Stock value", kpis["stock_value"]),
                    ("Slow SKUs", kpis["slow_count"]),
                    ("Locked capital", overview["deadstock"]["locked_capital"]),
                ],
            },
            {
                "section": "Financial health",
                "rows": [
                    ("AI health score", f"{health}/100"),
                    ("Growth vs last year %", growth_pct),
                    ("Past monthly revenue", finance.get("past_rev", 0)),
                    ("Past margin %", finance.get("past_margin", 0)),
                    ("Present margin %", finance.get("present_margin", 0)),
                    ("High-cost debt", finance.get("past_debt", 0)),
                    ("Debt rate %", finance.get("debt_rate", 0)),
                ],
            },
            {
                "section": "Customers",
                "rows": [
                    ("Average rating", kpis["rating"]),
                    ("Verified ratings", kpis["review_count"]),
                ],
            },
        ],
        "disclaimer": DISCLAIMER,
    }


def _flatten(data: dict) -> Iterable[tuple[str, str, str]]:
    for section in data["sections"]:
        for label, value in section["rows"]:
            yield section["section"], label, str(value)


def _report_text_lines(data: dict) -> list[str]:
    lines = [data["title"], f"Generated: {data['generated_at']}", ""]
    store = data["store"]
    lines += [
        f"Store: {store['name']}",
        f"Location: {store['location']}",
        f"Monthly goal: Rs. {store['monthly_goal']:,.0f}",
        "",
    ]
    for section in data["sections"]:
        lines.append(section["section"].upper())
        for label, value in section["rows"]:
            if isinstance(value, (int, float)):
                lines.append(f"  {label}: Rs. {value:,.2f}" if any(
                    token in label.lower() for token in ("sales", "profit", "revenue", "value", "capital", "debt", "spend")
                ) else f"  {label}: {value}")
            else:
                lines.append(f"  {label}: {value}")
        lines.append("")
    lines += [DISCLAIMER]
    return lines


def _pdf_from_lines(title: str, lines: list[str]) -> bytes:
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 16)
    pdf.multi_cell(0, 9, _pdf_safe(title), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)
    for line in lines:
        if line.isupper() and len(line) < 60:
            pdf.ln(2)
            pdf.set_font("Helvetica", "B", 11)
            pdf.multi_cell(0, 6, _pdf_safe(line), new_x="LMARGIN", new_y="NEXT")
            pdf.set_font("Helvetica", "", 10)
        else:
            pdf.set_font("Helvetica", "", 10)
            pdf.multi_cell(
                0,
                5.5,
                _pdf_safe(line) if line else " ",
                new_x="LMARGIN",
                new_y="NEXT",
            )
    return bytes(pdf.output())


def _docx_from_lines(title: str, lines: list[str]) -> bytes:
    doc = DocxDocument()
    doc.add_heading(title, level=1)
    for line in lines:
        if line.isupper() and len(line) < 60:
            doc.add_heading(line.title(), level=2)
        elif line:
            doc.add_paragraph(line)
    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def render_report(data: dict, fmt: str) -> tuple[bytes, str, str]:
    fmt = fmt.lower()
    filename = f"BGrow-Report-{datetime.now().strftime('%Y%m%d-%H%M')}.{fmt}"

    if fmt == "json":
        return json.dumps(data, indent=2, ensure_ascii=False).encode("utf-8"), MEDIA_TYPES[fmt], filename

    if fmt in ("csv", "xlsx"):
        if fmt == "csv":
            buffer = io.StringIO()
            writer = csv.writer(buffer)
            writer.writerow(["Section", "Metric", "Value"])
            for row in _flatten(data):
                writer.writerow(row)
            writer.writerow(["Notice", "Disclaimer", DISCLAIMER])
            return buffer.getvalue().encode("utf-8-sig"), MEDIA_TYPES[fmt], filename

        workbook = Workbook()
        sheet = workbook.active
        sheet.title = "BGrow Report"
        sheet.append(["Section", "Metric", "Value"])
        for row in _flatten(data):
            sheet.append(list(row))
        sheet.append(["Notice", "Disclaimer", DISCLAIMER])
        sheet.column_dimensions["A"].width = 24
        sheet.column_dimensions["B"].width = 32
        sheet.column_dimensions["C"].width = 48
        buffer = io.BytesIO()
        workbook.save(buffer)
        return buffer.getvalue(), MEDIA_TYPES[fmt], filename

    lines = _report_text_lines(data)

    if fmt == "pdf":
        return _pdf_from_lines(data["title"], lines), MEDIA_TYPES[fmt], filename
    if fmt == "docx":
        return _docx_from_lines(data["title"], lines), MEDIA_TYPES[fmt], filename
    if fmt == "txt":
        return ("\n".join(lines)).encode("utf-8"), MEDIA_TYPES[fmt], filename
    raise ValueError(f"Unsupported export format: {fmt}")


# --------------------------------------------------------------------------- #
# Copilot transcript
# --------------------------------------------------------------------------- #
def render_transcript(messages: list[dict], fmt: str = "txt") -> tuple[bytes, str, str]:
    fmt = fmt.lower()
    filename = f"BGrow-AI-Transcript-{datetime.now().strftime('%Y%m%d-%H%M')}.{fmt}"
    lines = ["BGrow AI Copilot Transcript", f"Generated: {_now_label()}", ""]
    for message in messages:
        stamp = message["created_at"]
        role = "YOU" if message["role"] == "user" else "BGROW AI"
        lines.append(f"[{stamp}] {role}: {message['content']}")
        lines.append("")
    lines.append(DISCLAIMER)

    if fmt == "pdf":
        return _pdf_from_lines("BGrow AI Copilot Transcript", lines), MEDIA_TYPES[fmt], filename
    return "\n".join(lines).encode("utf-8"), MEDIA_TYPES["txt"], filename


# --------------------------------------------------------------------------- #
# Scheme dossier packet
# --------------------------------------------------------------------------- #
def render_dossier(store, scheme: dict, overview: dict, health: int, fmt: str = "pdf") -> tuple[bytes, str, str]:
    fmt = fmt.lower()
    filename = f"BGrow-{scheme['id']}-Dossier-{datetime.now().strftime('%Y%m%d')}.{fmt}"
    forecast = overview["forecast"]
    kpis = overview["kpis"]
    lines = [
        f"MSME Scheme Dossier — {scheme['title']}",
        "",
        f"Merchant: {store.name}",
        f"Location: {store.city}, {store.state}",
        f"GST verified: {'Yes' if store.gst_verified else 'No'}",
        f"Live annualized run-rate: Rs. {forecast['projected_revenue'] * 12:,.0f} / yr",
        f"Monthly projection: Rs. {forecast['projected_revenue']:,.0f}",
        f"Today's sales: Rs. {kpis['daily_sales']:,.0f} from {kpis['tx_count']} bills",
        f"AI health score: {health}/100",
        "",
        "SCHEME DETAILS",
        f"Category: {scheme['category']}",
        f"Sanction limit: {scheme['limit']}",
        f"Indicative rate / grant: {scheme['interest']}",
        f"Indicative benefit: {scheme['subsidy']}",
        f"Description: {scheme['desc']}",
        "",
        "Note: scheme figures are indicative; verify on the official portal before applying.",
        DISCLAIMER,
    ]
    if fmt == "pdf":
        return _pdf_from_lines(f"MSME Scheme Dossier — {scheme['title']}", lines), MEDIA_TYPES["pdf"], filename
    if fmt == "docx":
        return _docx_from_lines(f"MSME Scheme Dossier — {scheme['title']}", lines), MEDIA_TYPES["docx"], filename
    return "\n".join(lines).encode("utf-8"), MEDIA_TYPES["txt"], filename
