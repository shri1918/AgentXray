from datetime import datetime

from sqlalchemy.ext.asyncio import AsyncSession

from app.instrumentation.base import ParsedToolCall
from app.models.project import Project
from app.services.event_service import emit_event
from app.services.trace_service import create_or_update_span


async def record_model_tool_calls(
    db: AsyncSession,
    *,
    project: Project,
    trace_id: str,
    parent_span_id: str,
    provider: str,
    model: str | None,
    tool_calls: list[ParsedToolCall],
    timestamp: datetime,
) -> None:
    """Create child tool_call spans and events for each tool invocation returned by an LLM."""
    for tc in tool_calls:
        tool_span = await create_or_update_span(
            db,
            project=project,
            trace_id=trace_id,
            parent_span_id=parent_span_id,
            span_type="tool_call",
            name=tc.name,
            span_status="ok",
            provider=provider,
            model=model,
            started_at=timestamp,
            ended_at=timestamp,
            duration_ms=0.0,
            input_data={"tool_call_id": tc.id, "arguments": tc.arguments},
            metadata={"tool_name": tc.name, "tool_call_id": tc.id},
        )
        await emit_event(
            db,
            project=project,
            trace_id=trace_id,
            span_id=tool_span.id,
            parent_span_id=parent_span_id,
            event_type="tool_call",
            status="ok",
            provider=provider,
            model=model,
            timestamp=timestamp,
            payload={
                "tool_call_id": tc.id,
                "name": tc.name,
                "arguments": tc.arguments,
            },
        )
