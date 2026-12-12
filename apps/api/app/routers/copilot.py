import json
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import DISCLAIMER, settings
from app.db.base import get_db
from app.db.models import ChatMessage, Store
from app.deps import get_current_store, rate_limiter
from app.schemas import ChatRequest
from app.services.copilot import generate_reply
from app.services.export import render_transcript

router = APIRouter(prefix="/api/v1/copilot", tags=["copilot"])


def _message_out(message: ChatMessage) -> dict:
    try:
        actions = json.loads(message.actions_json or "[]")
    except json.JSONDecodeError:
        actions = []
    return {
        "id": message.id,
        "role": message.role,
        "content": message.content,
        "actions": actions,
        "created_at": message.created_at.strftime("%I:%M %p"),
    }


@router.post("/chat")
async def chat(
    payload: ChatRequest,
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
    _: None = Depends(rate_limiter("chat", settings.RATE_LIMIT_CHAT)),
) -> dict:
    # Retention policy: transcripts older than CHAT_RETENTION_DAYS are erased on the
    # next message, so the store never accumulates unbounded personal history.
    cutoff = datetime.utcnow() - timedelta(days=settings.CHAT_RETENTION_DAYS)
    await db.execute(
        delete(ChatMessage).where(
            ChatMessage.store_id == store.id, ChatMessage.created_at < cutoff
        )
    )

    result = await generate_reply(db, store, payload.message)

    db.add(
        ChatMessage(store_id=store.id, role="user", content=payload.message, actions_json="[]")
    )
    db.add(
        ChatMessage(
            store_id=store.id,
            role="assistant",
            content=result["reply"],
            actions_json=json.dumps(result["actions"]),
        )
    )
    await db.commit()
    return result


@router.get("/history")
async def history(
    store: Store = Depends(get_current_store), db: AsyncSession = Depends(get_db)
) -> dict:
    messages = list(
        await db.scalars(
            select(ChatMessage)
            .where(ChatMessage.store_id == store.id)
            .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
        )
    )
    return {"messages": [_message_out(message) for message in messages]}


@router.delete("/history")
async def clear_history(
    store: Store = Depends(get_current_store), db: AsyncSession = Depends(get_db)
) -> dict:
    await db.execute(delete(ChatMessage).where(ChatMessage.store_id == store.id))
    welcome = (
        f"Conversation cleared. I'm live-synced with **{store.name}**'s POS counter. "
        "How can I help?"
    )
    db.add(
        ChatMessage(
            store_id=store.id,
            role="assistant",
            content=welcome + f"\n\n_{DISCLAIMER}_",
            actions_json=json.dumps(
                [
                    {"label": "30-Day Forecast", "route": "/overview"},
                    {"label": "Slow Stock", "route": "/inventory?filter=clearance"},
                ]
            ),
        )
    )
    await db.commit()
    return {"cleared": True}


@router.get("/export")
async def export_chat(
    format: str = Query(default="txt", pattern="^(txt|pdf)$"),
    store: Store = Depends(get_current_store),
    db: AsyncSession = Depends(get_db),
) -> Response:
    messages = list(
        await db.scalars(
            select(ChatMessage)
            .where(ChatMessage.store_id == store.id)
            .order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc())
        )
    )
    payload = [
        {
            "role": message.role,
            "content": message.content,
            "created_at": message.created_at.strftime("%d %b %Y %I:%M %p"),
        }
        for message in messages
    ]
    content, media_type, filename = render_transcript(payload, fmt=format)
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
