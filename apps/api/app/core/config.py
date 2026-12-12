"""Application configuration — single place that reads the environment."""
from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

# apps/api/.env
BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")

DISCLAIMER = (
    "Advisory Notice: Financial projections and AI insights are algorithmic "
    "estimates for planning purposes, not guaranteed financial advice."
)


def _csv(name: str, default: str) -> list[str]:
    return [item.strip() for item in os.getenv(name, default).split(",") if item.strip()]


class Settings:
    APP_NAME = "BGrow — AI Business Advisory API (SIH26091)"
    VERSION = "1.0.0"
    ENVIRONMENT = os.getenv("ENVIRONMENT", "development")

    DATABASE_URL = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./sih26091.db")
    # Run Alembic migrations on startup (dev/test); production start command can own this.
    AUTO_MIGRATE = os.getenv("AUTO_MIGRATE", "true").lower() in {"1", "true", "yes", "on"}
    # Chat transcripts older than this are pruned on the next message.
    CHAT_RETENTION_DAYS = int(os.getenv("CHAT_RETENTION_DAYS", "90"))

    JWT_SECRET = os.getenv("JWT_SECRET", "dev-only-change-me-in-env")
    JWT_ALGORITHM = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))

    CORS_ORIGINS = _csv(
        "CORS_ORIGINS", "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173"
    )

    MAX_UPLOAD_SIZE_MB = int(os.getenv("MAX_UPLOAD_SIZE_MB", "10"))
    ALLOWED_UPLOAD_TYPES = _csv(
        "ALLOWED_UPLOAD_TYPES",
        "application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,"
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,"
        "application/json,text/plain",
    )

    RATE_LIMIT_DEFAULT = int(os.getenv("RATE_LIMIT_DEFAULT", "120"))
    RATE_LIMIT_CHAT = int(os.getenv("RATE_LIMIT_CHAT", "20"))
    RATE_LIMIT_UPLOAD = int(os.getenv("RATE_LIMIT_UPLOAD", "10"))

    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
    GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
    LLM_PRIMARY_PROVIDER = os.getenv("LLM_PRIMARY_PROVIDER", "gemini")
    LLM_FALLBACK_PROVIDER = os.getenv("LLM_FALLBACK_PROVIDER", "groq")
    GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-1.5-flash")
    GROQ_MODEL = os.getenv("GROQ_MODEL", "llama-3.1-8b-instant")
    LLM_TIMEOUT_SECONDS = float(os.getenv("LLM_TIMEOUT_SECONDS", "12"))

    LOG_LEVEL = os.getenv("LOG_LEVEL", "info")

    # Demo account auto-seeded on first boot.
    DEMO_EMAIL = os.getenv("DEMO_EMAIL", "demo@bgrow.in")
    DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "demo1234")


settings = Settings()
