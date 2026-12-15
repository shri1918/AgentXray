import asyncio
import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import desc, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.redaction import sanitize_json_value
from app.models.project import Project
from app.models.telemetry import Event, Span, Trace
from app.services.cost_service import calculate_cost_usd
from app.services.event_service import emit_event


async def ensure_trace(
    db: AsyncSession,
    *,
    project: Project,
    trace_id: str | None = None,
    name: str = "llm-execution",
    provider: str | None = None,
    model: str | None = None,
    started_at: datetime | None = None,
    metadata: dict[str, Any] | None = None,
) -> tuple[Trace, bool]:
    """Fetch an existing trace within project or create a new trace record."""
    tid = trace_id or str(uuid.uuid4())
    proj_id = project.id
    org_id = project.organization_id

    existing = await db.scalar(select(Trace).where(Trace.id == tid))
    if existing is not None:
        if existing.project_id != proj_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Trace ID belongs to another project.",
            )
        if provider and not existing.provider:
            existing.provider = provider
        if model and not existing.model:
            existing.model = model
        return existing, False

    sanitized_meta = (
        sanitize_json_value(metadata, redact_sensitive=project.redact_sensitive)
        if metadata is not None
        else None
    )

    for attempt in range(8):
        trace = Trace(
            id=tid,
            organization_id=org_id,
            project_id=proj_id,
            name=name,
            status="running",
            provider=provider,
            model=model,
            started_at=started_at or datetime.now(UTC),
            metadata_json=sanitized_meta,
        )
        try:
            async with db.begin_nested():
                db.add(trace)
                await db.flush()
            return trace, True
        except IntegrityError:
            await db.rollback()
            # Re-hydrate project after rollback so attributes are not expired.
            await db.scalar(select(Project).where(Project.id == proj_id))
            concurrent = await db.scalar(select(Trace).where(Trace.id == tid))
            if concurrent is not None:
                if concurrent.project_id != proj_id:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Trace ID belongs to another project.",
                    )
                return concurrent, False
            if attempt < 7:
                await asyncio.sleep(0.02)

    raise HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="Concurrent trace initialization conflict; please retry.",
    )


async def create_or_update_span(
    db: AsyncSession,
    *,
    project: Project,
    trace_id: str,
    span_id: str | None = None,
    parent_span_id: str | None = None,
    span_type: str = "custom_span",
    name: str,
    span_status: str = "running",
    provider: str | None = None,
    model: str | None = None,
    started_at: datetime | None = None,
    ended_at: datetime | None = None,
    duration_ms: float | None = None,
    ttft_ms: float | None = None,
    tokens_per_second: float | None = None,
    input_tokens: int | None = None,
    output_tokens: int | None = None,
    cached_tokens: int | None = None,
    input_data: dict[str, Any] | None = None,
    output_data: dict[str, Any] | None = None,
    metadata: dict[str, Any] | None = None,
    error_message: str | None = None,
) -> Span:
    """Create or update a span inside a trace, applying redaction and prompt-capture rules."""
    sid = span_id or str(uuid.uuid4())
    span = await db.scalar(
        select(Span).where(Span.id == sid, Span.project_id == project.id)
    )

    if not project.capture_prompts and span_type in {"llm_request", "llm_response", "llm_call"}:
        effective_input = {"redacted": "Prompt capture disabled for this project"} if input_data is not None else None
        effective_output = {"redacted": "Response capture disabled for this project"} if output_data is not None else None
    else:
        effective_input = (
            sanitize_json_value(input_data, redact_sensitive=project.redact_sensitive)
            if input_data is not None
            else None
        )
        effective_output = (
            sanitize_json_value(output_data, redact_sensitive=project.redact_sensitive)
            if output_data is not None
            else None
        )

    effective_meta = (
        sanitize_json_value(metadata, redact_sensitive=project.redact_sensitive)
        if metadata is not None
        else None
    )

    if span is None:
        span = Span(
            id=sid,
            trace_id=trace_id,
            organization_id=project.organization_id,
            project_id=project.id,
            parent_span_id=parent_span_id,
            span_type=span_type,
            name=name,
            status=span_status,
            provider=provider,
            model=model,
            started_at=started_at or datetime.now(UTC),
            ended_at=ended_at,
            duration_ms=duration_ms,
            ttft_ms=ttft_ms,
            tokens_per_second=tokens_per_second,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cached_tokens=cached_tokens,
            input_json=effective_input,
            output_json=effective_output,
            metadata_json=effective_meta,
            error_message=error_message,
        )
        db.add(span)
    else:
        span.status = span_status
        if parent_span_id is not None:
            span.parent_span_id = parent_span_id
        if provider is not None:
            span.provider = provider
        if model is not None:
            span.model = model
        if ended_at is not None:
            span.ended_at = ended_at
        if duration_ms is not None:
            span.duration_ms = duration_ms
        if ttft_ms is not None:
            span.ttft_ms = ttft_ms
        if tokens_per_second is not None:
            span.tokens_per_second = tokens_per_second
        if input_tokens is not None:
            span.input_tokens = input_tokens
        if output_tokens is not None:
            span.output_tokens = output_tokens
        if cached_tokens is not None:
            span.cached_tokens = cached_tokens
        if effective_input is not None:
            span.input_json = effective_input
        if effective_output is not None:
            span.output_json = effective_output
        if effective_meta is not None:
            span.metadata_json = effective_meta
        if error_message is not None:
            span.error_message = error_message

    await db.flush()
    return span


async def finalize_trace_metrics(
    db: AsyncSession,
    *,
    project: Project,
    trace: Trace,
    trace_status: str,
    ended_at: datetime | None = None,
    duration_ms: float | None = None,
    input_tokens: int | None = None,
    output_tokens: int | None = None,
    cached_tokens: int | None = None,
    error_message: str | None = None,
    emit_completion_event: bool = True,
) -> Trace:
    """Update trace status, latency, actual token totals, and estimated cost."""
    end_ts = ended_at or datetime.now(UTC)
    trace.status = trace_status
    trace.ended_at = end_ts
    if duration_ms is not None:
        trace.duration_ms = duration_ms
    elif trace.started_at is not None:
        started = trace.started_at
        if started.tzinfo is None:
            started = started.replace(tzinfo=UTC)
        trace.duration_ms = max(0.0, (end_ts - started).total_seconds() * 1000.0)

    if input_tokens is not None:
        trace.input_tokens = (trace.input_tokens or 0) + input_tokens if trace.input_tokens else input_tokens
    if output_tokens is not None:
        trace.output_tokens = (trace.output_tokens or 0) + output_tokens if trace.output_tokens else output_tokens
    if cached_tokens is not None:
        trace.cached_tokens = (trace.cached_tokens or 0) + cached_tokens if trace.cached_tokens else cached_tokens

    cost_result = await calculate_cost_usd(
        db,
        provider=trace.provider,
        model=trace.model,
        input_tokens=trace.input_tokens,
        output_tokens=trace.output_tokens,
        cached_tokens=trace.cached_tokens,
    )
    trace.estimated_cost_usd = cost_result.cost_usd
    if error_message:
        trace.error_message = error_message

    if emit_completion_event:
        await emit_event(
            db,
            project=project,
            trace_id=trace.id,
            event_type="error" if trace_status == "error" else "trace_completed",
            status=trace_status,
            provider=trace.provider,
            model=trace.model,
            timestamp=end_ts,
            duration_ms=trace.duration_ms,
            payload={
                "input_tokens": trace.input_tokens,
                "output_tokens": trace.output_tokens,
                "estimated_cost_usd": trace.estimated_cost_usd,
                "error_message": error_message,
            },
        )
    await db.flush()
    return trace


async def list_traces(
    db: AsyncSession,
    *,
    project_id: str,
    search: str | None = None,
    provider: str | None = None,
    model: str | None = None,
    trace_status: str | None = None,
    min_latency_ms: float | None = None,
    max_latency_ms: float | None = None,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[Trace], int]:
    """Query filtered traces within a single project."""
    base_stmt = select(Trace).where(Trace.project_id == project_id)
    count_stmt = select(func.count(Trace.id)).where(Trace.project_id == project_id)

    filters = []
    if search:
        pattern = f"%{search.strip()}%"
        filters.append(
            Trace.name.ilike(pattern)
            | Trace.id.ilike(pattern)
            | Trace.model.ilike(pattern)
        )
    if provider:
        filters.append(Trace.provider == provider.lower().strip())
    if model:
        filters.append(Trace.model.ilike(f"%{model.strip()}%"))
    if trace_status:
        filters.append(Trace.status == trace_status.lower().strip())
    if min_latency_ms is not None:
        filters.append(Trace.duration_ms >= min_latency_ms)
    if max_latency_ms is not None:
        filters.append(Trace.duration_ms <= max_latency_ms)
    if start_date is not None:
        filters.append(Trace.started_at >= start_date)
    if end_date is not None:
        filters.append(Trace.started_at <= end_date)

    for condition in filters:
        base_stmt = base_stmt.where(condition)
        count_stmt = count_stmt.where(condition)

    total = int((await db.scalar(count_stmt)) or 0)
    rows = list(
        (
            await db.scalars(
                base_stmt.order_by(desc(Trace.started_at)).limit(limit).offset(offset)
            )
        ).all()
    )
    return rows, total


async def get_trace_detail(
    db: AsyncSession,
    *,
    project_id: str,
    trace_id: str,
) -> tuple[Trace, list[Span], list[Event]]:
    """Load a trace with all associated spans and events for graph reconstruction."""
    trace = await db.scalar(
        select(Trace).where(Trace.id == trace_id, Trace.project_id == project_id)
    )
    if trace is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Trace not found.",
        )

    spans = list(
        (
            await db.scalars(
                select(Span)
                .where(Span.trace_id == trace.id, Span.project_id == project_id)
                .order_by(Span.started_at.asc())
            )
        ).all()
    )
    events = list(
        (
            await db.scalars(
                select(Event)
                .where(Event.trace_id == trace.id, Event.project_id == project_id)
                .order_by(Event.timestamp.asc())
            )
        ).all()
    )
    return trace, spans, events
