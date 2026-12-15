export interface LivenessResponse {
  status: "ok";
  service: string;
  version: string;
}

export interface ReadinessResponse {
  status: "ok" | "degraded";
  service: string;
  version: string;
  environment: string;
  storage_backend: string;
  database_connected: boolean;
  timestamp: string;
}

export interface User {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  created_at: string;
}

export interface AuthTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in_seconds: number;
  user: User;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  role: string | null;
  created_at: string;
}

export interface Project {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  description: string | null;
  capture_prompts: boolean;
  redact_sensitive: boolean;
  retention_days: number;
  created_at: string;
  updated_at: string;
}

export interface ApiKey {
  id: string;
  project_id: string;
  name: string;
  key_prefix: string;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
  raw_key?: string;
}

export interface ProviderConfig {
  id: string;
  project_id: string;
  provider: string;
  base_url: string;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface Trace {
  id: string;
  organization_id: string;
  project_id: string;
  name: string;
  status: string;
  provider: string | null;
  model: string | null;
  started_at: string;
  ended_at: string | null;
  duration_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cached_tokens: number | null;
  estimated_cost_usd: number | null;
  tokens_estimated: boolean;
  latency_estimated: boolean;
  error_message: string | null;
  metadata_json: Record<string, unknown> | null;
}

export interface TraceListResponse {
  items: Trace[];
  total: number;
  limit: number;
  offset: number;
}

export interface Span {
  id: string;
  trace_id: string;
  parent_span_id: string | null;
  span_type: string;
  name: string;
  status: string;
  provider: string | null;
  model: string | null;
  started_at: string;
  ended_at: string | null;
  duration_ms: number | null;
  ttft_ms: number | null;
  tokens_per_second: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cached_tokens: number | null;
  input_json: Record<string, unknown> | null;
  output_json: Record<string, unknown> | null;
  metadata_json: Record<string, unknown> | null;
  error_message: string | null;
}

export interface TelemetryEvent {
  id: string;
  event_uid: string;
  trace_id: string;
  span_id: string | null;
  parent_span_id: string | null;
  event_type: string;
  status: string;
  provider: string | null;
  model: string | null;
  timestamp: string;
  duration_ms: number | null;
  payload_json: Record<string, unknown> | null;
}

export interface GraphNodeData {
  id: string;
  span_id: string | null;
  label: string;
  span_type: string;
  status: string;
  provider: string | null;
  model: string | null;
  duration_ms: number | null;
}

export interface GraphEdgeData {
  id: string;
  source: string;
  target: string;
}

export interface TraceDetailResponse {
  trace: Trace;
  spans: Span[];
  events: TelemetryEvent[];
  graph: {
    nodes: GraphNodeData[];
    edges: GraphEdgeData[];
  };
}

export interface AnalyticsSummary {
  total_requests: number;
  successful_requests: number;
  failed_requests: number;
  error_rate: number;
  avg_latency_ms: number | null;
  p95_latency_ms: number | null;
  total_input_tokens: number;
  total_output_tokens: number;
  total_cached_tokens: number;
  total_tokens: number;
  estimated_cost_usd: number;
  estimated_cost_inr: number;
  cost_unavailable_count: number;
  active_projects: number;
  provider_distribution: Array<{
    provider: string;
    count: number;
    tokens: number;
    cost_usd: number;
  }>;
  model_usage: Array<{
    model: string;
    provider: string;
    count: number;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number;
    avg_latency_ms: number | null;
  }>;
  requests_over_time: Array<{
    bucket: string;
    total: number;
    errors: number;
    avg_latency_ms: number | null;
    tokens: number;
    cost_usd: number;
  }>;
  latency_distribution: Array<{
    bucket: string;
    count: number;
  }>;
  most_expensive_traces: Trace[];
  slowest_traces: Trace[];
  recent_traces: Trace[];
}

export interface ModelPricing {
  id: string;
  provider: string;
  model: string;
  input_cost_per_1m_usd: number;
  output_cost_per_1m_usd: number;
  cached_input_cost_per_1m_usd: number | null;
}

export interface GpuDeviceMetrics {
  index: number;
  name: string;
  gpu_utilization_pct: number;
  vram_utilization_pct: number;
  memory_used_mb: number;
  memory_total_mb: number;
  temperature_c: number | null;
  power_watts: number | null;
  power_limit_watts: number | null;
}

export interface GpuMetricsResponse {
  is_simulated: boolean;
  source: string;
  driver_version: string | null;
  devices: GpuDeviceMetrics[];
  timestamp: string;
}
