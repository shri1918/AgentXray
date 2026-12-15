from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.auth import User
from app.models.telemetry import Event, Span
from app.schemas.telemetry import (
    EventResponse,
    GraphEdge,
    GraphNode,
    SpanResponse,
    TraceDetailResponse,
    TraceGraph,
    TraceListResponse,
    TraceResponse,
)
from app.services.project_service import require_project_access
from app.services.trace_service import get_trace_detail, list_traces

router = APIRouter(prefix="/api/v1/projects/{project_id}", tags=["traces"])


def _build_trace_graph(trace_id: str, trace_name: str, trace_status: str, spans: list[Span]) -> TraceGraph:
    """Construct dynamic DAG nodes and edges from spans, resilient to out-of-order arrival."""
    root_id = f"trace:{trace_id}"
    nodes: list[GraphNode] = [
        GraphNode(
            id=root_id,
            label=trace_name,
            span_type="trace_root",
            status=trace_status,
        )
    ]
    span_ids = {s.id for s in spans}
    edges: list[GraphEdge] = []

    for span in spans:
        nodes.append(
            GraphNode(
                id=span.id,
                span_id=span.id,
                label=span.name,
                span_type=span.span_type,
                status=span.status,
                provider=span.provider,
                model=span.model,
                duration_ms=span.duration_ms,
            )
        )
        parent = (
            span.parent_span_id
            if span.parent_span_id and span.parent_span_id in span_ids and span.parent_span_id != span.id
            else root_id
        )
        edges.append(GraphEdge(id=f"{parent}->{span.id}", source=parent, target=span.id))

    return TraceGraph(nodes=nodes, edges=edges)


@router.get("/traces", response_model=TraceListResponse)
async def get_project_traces(
    project_id: str,
    search: str | None = Query(default=None),
    provider: str | None = Query(default=None),
    model: str | None = Query(default=None),
    status: str | None = Query(default=None),
    min_latency_ms: float | None = Query(default=None, ge=0),
    max_latency_ms: float | None = Query(default=None, ge=0),
    start_date: datetime | None = Query(default=None),
    end_date: datetime | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TraceListResponse:
    """List filtered traces for an authorized project."""
    await require_project_access(db, project_id, current_user.id, min_role="viewer")
    rows, total = await list_traces(
        db,
        project_id=project_id,
        search=search,
        provider=provider,
        model=model,
        trace_status=status,
        min_latency_ms=min_latency_ms,
        max_latency_ms=max_latency_ms,
        start_date=start_date,
        end_date=end_date,
        limit=limit,
        offset=offset,
    )
    return TraceListResponse(
        items=[TraceResponse.model_validate(item) for item in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/traces/{trace_id}", response_model=TraceDetailResponse)
async def get_project_trace_detail(
    project_id: str,
    trace_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TraceDetailResponse:
    """Return full trace metadata, spans, events, and dynamically built execution graph."""
    await require_project_access(db, project_id, current_user.id, min_role="viewer")
    trace, spans, events = await get_trace_detail(
        db,
        project_id=project_id,
        trace_id=trace_id,
    )
    return TraceDetailResponse(
        trace=TraceResponse.model_validate(trace),
        spans=[SpanResponse.model_validate(s) for s in spans],
        events=[EventResponse.model_validate(e) for e in events],
        graph=_build_trace_graph(trace.id, trace.name, trace.status, spans),
    )


@router.get("/events", response_model=list[EventResponse])
async def recover_project_events(
    project_id: str,
    since: datetime | None = Query(default=None),
    limit: int = Query(default=200, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[EventResponse]:
    """HTTP recovery endpoint allowing dashboards to replay missed events after reconnect."""
    await require_project_access(db, project_id, current_user.id, min_role="viewer")
    stmt = select(Event).where(Event.project_id == project_id)
    if since is not None:
        stmt = stmt.where(Event.timestamp > since)
    rows = list(
        (await db.scalars(stmt.order_by(Event.timestamp.asc()).limit(limit))).all()
    )
    return [EventResponse.model_validate(item) for item in rows]
