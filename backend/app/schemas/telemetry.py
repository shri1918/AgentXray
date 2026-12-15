from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class SpanIngestItem(BaseModel):
    """Single custom span or telemetry event submitted via /v1/spans."""

    trace_id: str | None = Field(default=None, max_length=64)
    trace_name: str | None = Field(default=None, max_length=255)
    span_id: str | None = Field(default=None, max_length=64)
    parent_span_id: str | None = Field(default=None, max_length=64)
    event_id: str | None = Field(default=None, max_length=64)
    event_type: str = Field(default="custom_span", max_length=64)
    span_type: str = Field(default="custom_span", max_length=64)
    name: str = Field(min_length=1, max_length=255)
    status: str = Field(default="ok", max_length=32)
    provider: str | None = Field(default=None, max_length=64)
    model: str | None = Field(default=None, max_length=128)
    started_at: datetime | None = None
    ended_at: datetime | None = None
    duration_ms: float | None = Field(default=None, ge=0)
    input_tokens: int | None = Field(default=None, ge=0)
    output_tokens: int | None = Field(default=None, ge=0)
    input: dict[str, Any] | None = None
    output: dict[str, Any] | None = None
    metadata: dict[str, Any] | None = None
    error_message: str | None = None
    finalize_trace: bool = False


class SpanBatchIngestRequest(BaseModel):
    """Batch wrapper for ingesting multiple spans in a single HTTP request."""

    spans: list[SpanIngestItem] = Field(min_length=1, max_length=500)


class SpanIngestResponse(BaseModel):
    accepted_count: int
    deduplicated_count: int
    trace_ids: list[str]


class TraceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    organization_id: str
    project_id: str
    name: str
    status: str
    provider: str | None
    model: str | None
    started_at: datetime
    ended_at: datetime | None
    duration_ms: float | None
    input_tokens: int | None
    output_tokens: int | None
    cached_tokens: int | None
    estimated_cost_usd: float | None
    tokens_estimated: bool
    latency_estimated: bool
    error_message: str | None
    metadata_json: dict[str, Any] | None


class TraceListResponse(BaseModel):
    items: list[TraceResponse]
    total: int
    limit: int
    offset: int


class SpanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    trace_id: str
    parent_span_id: str | None
    span_type: str
    name: str
    status: str
    provider: str | None
    model: str | None
    started_at: datetime
    ended_at: datetime | None
    duration_ms: float | None
    ttft_ms: float | None
    tokens_per_second: float | None
    input_tokens: int | None
    output_tokens: int | None
    cached_tokens: int | None
    input_json: dict[str, Any] | None
    output_json: dict[str, Any] | None
    metadata_json: dict[str, Any] | None
    error_message: str | None


class EventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    event_uid: str
    trace_id: str
    span_id: str | None
    parent_span_id: str | None
    event_type: str
    status: str
    provider: str | None
    model: str | None
    timestamp: datetime
    duration_ms: float | None
    payload_json: dict[str, Any] | None


class GraphNode(BaseModel):
    id: str
    span_id: str | None = None
    label: str
    span_type: str
    status: str
    provider: str | None = None
    model: str | None = None
    duration_ms: float | None = None


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str


class TraceGraph(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]


class TraceDetailResponse(BaseModel):
    trace: TraceResponse
    spans: list[SpanResponse]
    events: list[EventResponse]
    graph: TraceGraph
