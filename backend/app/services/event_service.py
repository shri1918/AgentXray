import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redaction import sanitize_json_value
from app.models.project import Project
from app.models.telemetry import Event
from app.services.broker import event_broker


def build_event_payload(event: Event) -> dict[str, Any]:
    """Serialize an Event ORM model into a WebSocket/HTTP JSON dictionary."""
    return {
        "id": event.id,
        "event_id": event.event_uid,
        "trace_id": event.trace_id,
        "span_id": event.span_id,
        "parent_span_id": event.parent_span_id,
        "organization_id": event.organization_id,
        "project_id": event.project_id,
        "event_type": event.event_type,
        "status": event.status,
        "provider": event.provider,
        "model": event.model,
        "timestamp": event.timestamp.isoformat(),
        "duration_ms": event.duration_ms,
        "payload": event.payload_json,
    }


async def emit_event(
    db: AsyncSession,
    *,
    project: Project,
    trace_id: str,
    event_type: str,
    span_id: str | None = None,
    parent_span_id: str | None = None,
    event_uid: str | None = None,
    status: str = "ok",
    provider: str | None = None,
    model: str | None = None,
    timestamp: datetime | None = None,
    duration_ms: float | None = None,
    payload: dict[str, Any] | None = None,
    publish: bool = True,
) -> tuple[Event, bool]:
    """Persist an idempotent telemetry event and broadcast to project subscribers.

    Returns (event, created) where created is False when deduplicated by event_uid.
    """
    uid = event_uid or str(uuid.uuid4())
    existing = await db.scalar(select(Event).where(Event.event_uid == uid))
    if existing is not None:
        return existing, False

    sanitized_payload = (
        sanitize_json_value(payload, redact_sensitive=project.redact_sensitive)
        if payload is not None
        else None
    )

    event = Event(
        event_uid=uid,
        trace_id=trace_id,
        span_id=span_id,
        parent_span_id=parent_span_id,
        organization_id=project.organization_id,
        project_id=project.id,
        event_type=event_type,
        status=status,
        provider=provider,
        model=model,
        timestamp=timestamp or datetime.now(UTC),
        duration_ms=duration_ms,
        payload_json=sanitized_payload,
    )
    db.add(event)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        deduped = await db.scalar(select(Event).where(Event.event_uid == uid))
        if deduped is not None:
            return deduped, False
        raise

    if publish:
        await event_broker.publish(project.id, build_event_payload(event))
    return event, True
