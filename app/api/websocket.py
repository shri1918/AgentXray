import asyncio

import jwt
from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.core.security import API_KEY_PREFIX, decode_jwt_token
from app.models.auth import User
from app.services.broker import event_broker
from app.services.project_service import require_project_access

router = APIRouter(tags=["websocket"])


@router.websocket("/ws/projects/{project_id}")
async def project_events_websocket(
    websocket: WebSocket,
    project_id: str,
    token: str | None = Query(default=None),
) -> None:
    """Authenticated project-scoped WebSocket streaming live telemetry events."""
    raw_token = token
    if not raw_token:
        auth_header = websocket.headers.get("authorization")
        if auth_header and auth_header.lower().startswith("bearer "):
            raw_token = auth_header[7:].strip()

    if not raw_token or raw_token.startswith(API_KEY_PREFIX):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    try:
        claims = decode_jwt_token(raw_token)
    except jwt.PyJWTError:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    if claims.get("type") != "access" or not claims.get("sub"):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    session_factory = getattr(websocket.app.state, "session_factory", AsyncSessionLocal)
    async with session_factory() as db:
        user = await db.scalar(select(User).where(User.id == claims["sub"]))
        if user is None or not user.is_active:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return
        try:
            await require_project_access(db, project_id, user.id, min_role="viewer")
        except Exception:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return

    await websocket.accept()
    queue = await event_broker.subscribe(project_id)
    await websocket.send_json({"type": "connected", "project_id": project_id})

    async def _sender() -> None:
        while True:
            event_payload = await queue.get()
            await websocket.send_json({"type": "telemetry_event", "data": event_payload})

    sender_task = asyncio.create_task(_sender())
    try:
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        sender_task.cancel()
        await event_broker.unsubscribe(project_id, queue)
