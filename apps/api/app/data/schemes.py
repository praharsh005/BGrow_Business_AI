"""Static MSME scheme catalogue (Indian government schemes for small merchants).

Data provenance: public scheme descriptions (MUDRA, CGTMSE, PMEGP, state textile
subvention). Figures are indicative and MUST be re-verified before submission —
the UI labels them as advisory.
"""
from __future__ import annotations

SCHEMES: list[dict] = [
    {
        "id": "mudra-tarun",
        "category": "working-capital",
        "badge": "98% Match",
        "title": "Pradhan Mantri MUDRA Yojana (Tarun Plus)",
        "limit": "Up to ₹10L – ₹20L",
        "interest": "8.90% – 9.40% p.a.",
        "subsidy": "Saves ₹41,850/yr vs informal credit",
        "desc": (
            "Ideal for refinancing existing high-cost debt and stocking fast-moving "
            "festive apparel."
        ),
    },
    {
        "id": "cgtmse-cc",
        "category": "working-capital",
        "badge": "95% Match",
        "title": "CGTMSE Collateral-Free Hybrid Cash Credit",
        "limit": "Up to ₹50L Overdraft",
        "interest": "9.25% p.a. • 85% Cover",
        "subsidy": "Interest only on utilized balance",
        "desc": (
            "Revolving credit line linked directly to POS GST turnover for seasonal "
            "wedding inventory expansion."
        ),
    },
    {
        "id": "pmegp-retail",
        "category": "subsidy",
        "badge": "88% Match",
        "title": "PMEGP Store Modernization Subsidy",
        "limit": "Up to ₹20L Project",
        "interest": "15% – 35% Margin Subsidy",
        "subsidy": "Up to ₹3.0L non-repayable grant",
        "desc": (
            "Capital subsidy for upgrading retail showroom lighting, barcode POS "
            "automation, and tailoring units."
        ),
    },
    {
        "id": "state-msme",
        "category": "subsidy",
        "badge": "92% Match",
        "title": "State MSME Textile Interest Subvention",
        "limit": "3% Interest Rebate",
        "interest": "Effective ~6.5% p.a.",
        "subsidy": "Direct bank reimbursement",
        "desc": (
            "Hyper-local state incentive for GST-registered apparel merchants using "
            "digital POS billing."
        ),
    },
]

SCHEMED_BY_ID = {scheme["id"]: scheme for scheme in SCHEMES}
