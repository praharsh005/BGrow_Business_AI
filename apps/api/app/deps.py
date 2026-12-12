"""Request dependencies: bearer auth, current user / store, scoped rate limits."""
from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import AsyncIterator, Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import decode_access_token
from app.db.base import get_db
from app.db.models import Store, User

bearer_scheme = HTTPBearer(auto_error=False)

# --------------------------------------------------------------------------- #
# Auth
# --------------------------------------------------------------------------- #
async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated. Provide a Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user_id = decode_access_token(credentials.credentials)
    if user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User no longer exists.")
    return user


async def get_current_store(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Store:
    store = await db.scalar(select(Store).where(Store.user_id == user.id).limit(1))
    if store is None:
        raise HTTPException(status_code=404, detail="No store is linked to this account.")
    return store


async def get_db_ctx(db: AsyncSession = Depends(get_db)) -> AsyncIterator[AsyncSession]:
    yield db


# --------------------------------------------------------------------------- #
# In-memory sliding-window rate limiter (single-process; swap for Redis in prod)
# --------------------------------------------------------------------------- #
_hits: dict[str, deque[float]] = defaultdict(deque)


def rate_limiter(scope: str, limit: int, window_seconds: int = 60):
    async def dependency(request: Request) -> None:
        client = request.client.host if request.client else "unknown"
        key = f"{scope}:{client}"
        now = time.monotonic()
        bucket = _hits[key]
        while bucket and now - bucket[0] > window_seconds:
            bucket.popleft()
        if len(bucket) >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please wait a moment and try again.",
            )
        bucket.append(now)

    return dependency
