from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.telemetry import TraceResponse


class ProviderBreakdownItem(BaseModel):
    provider: str
    count: int
    tokens: int
    cost_usd: float


class ModelUsageItem(BaseModel):
    model: str
    provider: str
    count: int
    input_tokens: int
    output_tokens: int
    cost_usd: float
    avg_latency_ms: float | None


class TimeSeriesBucket(BaseModel):
    bucket: str
    total: int
    errors: int
    avg_latency_ms: float | None
    tokens: int
    cost_usd: float


class LatencyBucket(BaseModel):
    bucket: str
    count: int


class AnalyticsSummaryResponse(BaseModel):
    total_requests: int
    successful_requests: int
    failed_requests: int
    error_rate: float
    avg_latency_ms: float | None
    p95_latency_ms: float | None
    total_input_tokens: int
    total_output_tokens: int
    total_cached_tokens: int
    total_tokens: int
    estimated_cost_usd: float
    estimated_cost_inr: float
    cost_unavailable_count: int
    active_projects: int
    provider_distribution: list[ProviderBreakdownItem]
    model_usage: list[ModelUsageItem]
    requests_over_time: list[TimeSeriesBucket]
    latency_distribution: list[LatencyBucket]
    most_expensive_traces: list[TraceResponse]
    slowest_traces: list[TraceResponse]
    recent_traces: list[TraceResponse]


class ModelPricingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    provider: str
    model: str
    input_cost_per_1m_usd: float
    output_cost_per_1m_usd: float
    cached_input_cost_per_1m_usd: float | None


class ModelPricingUpsertRequest(BaseModel):
    provider: str = Field(min_length=2, max_length=64)
    model: str = Field(min_length=1, max_length=128)
    input_cost_per_1m_usd: float = Field(ge=0.0)
    output_cost_per_1m_usd: float = Field(ge=0.0)
    cached_input_cost_per_1m_usd: float | None = Field(default=None, ge=0.0)


class GpuDeviceMetrics(BaseModel):
    index: int
    name: str
    gpu_utilization_pct: float
    vram_utilization_pct: float
    memory_used_mb: float
    memory_total_mb: float
    temperature_c: float | None = None
    power_watts: float | None = None
    power_limit_watts: float | None = None


class GpuMetricsResponse(BaseModel):
    is_simulated: bool
    source: str
    driver_version: str | None = None
    devices: list[GpuDeviceMetrics]
    timestamp: datetime
