from datetime import UTC, datetime

from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_project_from_api_key
from app.core.database import get_db
from app.instrumentation.otel import parse_otlp_trace_payload
from app.models.project import Project
from app.schemas.telemetry import (
    SpanBatchIngestRequest,
    SpanIngestItem,
    SpanIngestResponse,
)
from app.services.event_service import emit_event
from app.services.trace_service import (
    create_or_update_span,
    ensure_trace,
    finalize_trace_metrics,
)

router = APIRouter(tags=["telemetry-ingestion"])


async def _ingest_span_items(
    db: AsyncSession,
    project: Project,
    items: list[SpanIngestItem],
) -> SpanIngestResponse:
    accepted = 0
    deduplicated = 0
    trace_ids: list[str] = []
    seen_traces: set[str] = set()

    for item in items:
        now = datetime.now(UTC)
        started_at = item.started_at or now
        ended_at = item.ended_at or (started_at if item.status != "running" else None)
        duration_ms = item.duration_ms
        if duration_ms is None and ended_at is not None:
            s_ts = started_at if started_at.tzinfo else started_at.replace(tzinfo=UTC)
            e_ts = ended_at if ended_at.tzinfo else ended_at.replace(tzinfo=UTC)
            duration_ms = max(0.0, (e_ts - s_ts).total_seconds() * 1000.0)

        trace, created_trace = await ensure_trace(
            db,
            project=project,
            trace_id=item.trace_id,
            name=item.trace_name or item.name,
            provider=item.provider,
            model=item.model,
            started_at=started_at,
        )
        if trace.id not in seen_traces:
            seen_traces.add(trace.id)
            trace_ids.append(trace.id)

        if created_trace:
            await emit_event(
                db,
                project=project,
                trace_id=trace.id,
                event_type="trace_started",
                event_uid=f"trace_started:{trace.id}",
                status="running",
                provider=item.provider,
                model=item.model,
                timestamp=started_at,
                payload={"name": trace.name},
            )

        span = await create_or_update_span(
            db,
            project=project,
            trace_id=trace.id,
            span_id=item.span_id,
            parent_span_id=item.parent_span_id,
            span_type=item.span_type,
            name=item.name,
            span_status=item.status,
            provider=item.provider,
            model=item.model,
            started_at=started_at,
            ended_at=ended_at,
            duration_ms=round(duration_ms, 3) if duration_ms is not None else None,
            input_tokens=item.input_tokens,
            output_tokens=item.output_tokens,
            input_data=item.input,
            output_data=item.output,
            metadata=item.metadata,
            error_message=item.error_message,
        )

        _, event_created = await emit_event(
            db,
            project=project,
            trace_id=trace.id,
            span_id=span.id,
            parent_span_id=item.parent_span_id,
            event_uid=item.event_id,
            event_type=item.event_type,
            status=item.status,
            provider=item.provider,
            model=item.model,
            timestamp=ended_at or started_at,
            duration_ms=span.duration_ms,
            payload={
                "name": span.name,
                "span_type": span.span_type,
                "error_message": item.error_message,
            },
        )
        if event_created:
            accepted += 1
        else:
            deduplicated += 1

        if item.finalize_trace or item.event_type == "trace_completed":
            await finalize_trace_metrics(
                db,
                project=project,
                trace=trace,
                trace_status="error" if item.status == "error" else "ok",
                ended_at=ended_at or now,
                duration_ms=duration_ms,
                input_tokens=item.input_tokens,
                output_tokens=item.output_tokens,
                error_message=item.error_message,
                emit_completion_event=(item.event_type != "trace_completed"),
            )
        elif item.status == "error" and trace.status != "error":
            trace.status = "error"
            trace.error_message = item.error_message

    await db.commit()
    return SpanIngestResponse(
        accepted_count=accepted,
        deduplicated_count=deduplicated,
        trace_ids=trace_ids,
    )


@router.post(
    "/v1/spans",
    response_model=SpanIngestResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def ingest_spans(
    payload: SpanBatchIngestRequest | SpanIngestItem = Body(...),
    project: Project = Depends(get_project_from_api_key),
    db: AsyncSession = Depends(get_db),
) -> SpanIngestResponse:
    """Ingest a single custom span or batch of spans into a trace."""
    items = payload.spans if isinstance(payload, SpanBatchIngestRequest) else [payload]
    return await _ingest_span_items(db, project, items)


@router.post(
    "/v1/otlp/v1/traces",
    response_model=SpanIngestResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
@router.post(
    "/v1/traces",
    response_model=SpanIngestResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def ingest_otlp_traces(
    payload: dict = Body(...),
    project: Project = Depends(get_project_from_api_key),
    db: AsyncSession = Depends(get_db),
) -> SpanIngestResponse:
    """Ingest OpenTelemetry OTLP/HTTP JSON trace exports."""
    items = parse_otlp_trace_payload(payload)
    if not items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No spans found in OTLP ExportTraceServiceRequest payload.",
        )
    return await _ingest_span_items(db, project, items)
