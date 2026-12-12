from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token, hash_password, verify_password
from app.db.base import get_db
from app.db.models import Store, User
from app.db.seed import seed_store
from app.deps import get_current_user, rate_limiter
from app.schemas import LoginRequest, RegisterRequest, StoreOut, TokenResponse, UserOut

router = APIRouter(
    prefix="/api/v1/auth",
    tags=["auth"],
    dependencies=[Depends(rate_limiter("auth", 30))],
)


def _user_out(user: User, store: Store | None) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        name=user.name,
        store=StoreOut.model_validate(store) if store else None,
    )


async def _store_for(db: AsyncSession, user_id: int) -> Store | None:
    return await db.scalar(select(Store).where(Store.user_id == user_id).limit(1))


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    existing = await db.scalar(select(User).where(User.email == payload.email))
    if existing is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    user = User(
        email=payload.email,
        name=payload.name.strip(),
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    await db.flush()

    store = Store(
        user_id=user.id,
        name=payload.store_name.strip() or "My Store",
        city=payload.city.strip() or "Hyderabad",
        state=payload.state.strip() or "Telangana",
        area_type=payload.area_type,
    )
    db.add(store)
    await db.flush()

    if payload.seed_demo:
        await seed_store(db, store)

    await db.commit()
    await db.refresh(user)

    return TokenResponse(
        access_token=create_access_token(user.id),
        user=_user_out(user, store),
    )


@router.post("/login", response_model=TokenResponse)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    user = await db.scalar(select(User).where(User.email == payload.email.strip().lower()))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
        )
    store = await _store_for(db, user.id)
    return TokenResponse(
        access_token=create_access_token(user.id),
        user=_user_out(user, store),
    )


@router.get("/me", response_model=UserOut)
async def me(
    user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
) -> UserOut:
    store = await _store_for(db, user.id)
    return _user_out(user, store)
