"""Database setup plus the Alembic migration runner used at startup."""
from __future__ import annotations

import asyncio
from pathlib import Path
from typing import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings

API_DIR = Path(__file__).resolve().parents[2]

engine = create_async_engine(settings.DATABASE_URL, pool_pre_ping=True)

SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        yield session


def _upgrade_sync() -> None:
    """Run ``alembic upgrade head`` in a worker thread (own event loop)."""
    from alembic import command
    from alembic.config import Config

    config = Config(str(API_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(API_DIR / "alembic"))
    config.attributes["configure_logger"] = False
    command.upgrade(config, "head")


async def init_db() -> None:
    """Apply the schema. Alembic is authoritative; create_all is an explicit opt-out."""
    from app.db import models  # noqa: F401  (register mappers)

    if settings.AUTO_MIGRATE:
        await asyncio.to_thread(_upgrade_sync)
        return

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
