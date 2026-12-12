from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token, hash_password, verify_password
from app.db.base import get_db
from app.db.models import (
    ChatMessage,
    Customer,
    DailyMetric,
    Document,
    FinanceInput,
    Product,
    Sale,
    StockMovement,
    Store,
    User,
)
from app.db.seed import seed_store
from app.deps import get_current_user, rate_limiter
from app.schemas import (
    DeleteAccountRequest,
    LoginRequest,
    RegisterRequest,
    StoreOut,
    TokenResponse,
    UserOut,
)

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


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
async def delete_account(
    payload: DeleteAccountRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Erase the account and every row it owns (deletion-on-request).

    Rows are deleted explicitly in dependency order so the behaviour is identical on
    SQLite (foreign keys off by default) and Postgres. Requires the password again
    because the action is irreversible.
    """
    if not verify_password(payload.password, user.password_hash):
        # 403, not 401: the token is valid but this action is forbidden without the
        # right password. A 401 would trigger the client's global logout handler.
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Incorrect password.")

    store_ids = list(await db.scalars(select(Store.id).where(Store.user_id == user.id)))
    for store_id in store_ids:
        for model in (
            StockMovement,
            ChatMessage,
            Document,
            FinanceInput,
            DailyMetric,
            Sale,
            Customer,
            Product,
        ):
            await db.execute(delete(model).where(model.store_id == store_id))
        await db.execute(delete(Store).where(Store.id == store_id))
    await db.execute(delete(User).where(User.id == user.id))
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
