import { useAuthStore } from "@/stores/authStore";
import type {
  AnalyticsSummary,
  ApiKey,
  AuthTokenResponse,
  GpuMetricsResponse,
  LivenessResponse,
  ModelPricing,
  Organization,
  Project,
  ProviderConfig,
  ReadinessResponse,
  TelemetryEvent,
  TraceDetailResponse,
  TraceListResponse,
  User,
} from "@/types/api";

const DEFAULT_API_BASE_URL = "http://localhost:8000";
const DEFAULT_WS_BASE_URL = "ws://localhost:8000";

export function getApiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL;
}

export function getWsBaseUrl(): string {
  return process.env.NEXT_PUBLIC_WS_BASE_URL || DEFAULT_WS_BASE_URL;
}

export class ApiClientError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
  }
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
  options?: { auth?: boolean; retryRefresh?: boolean },
): Promise<T> {
  const useAuth = options?.auth ?? true;
  const allowRetry = options?.retryRefresh ?? true;
  const state = useAuthStore.getState();

  const headers = new Headers(init?.headers);
  if (!headers.has("Content-Type") && init?.body) {
    headers.set("Content-Type", "application/json");
  }
  if (useAuth && state.accessToken) {
    headers.set("Authorization", `Bearer ${state.accessToken}`);
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  });

  if (
    response.status === 401 &&
    useAuth &&
    allowRetry &&
    state.refreshToken &&
    !path.startsWith("/api/v1/auth/")
  ) {
    const refreshed = await tryRefreshSession(state.refreshToken);
    if (refreshed) {
      return requestJson<T>(path, init, { auth: true, retryRefresh: false });
    }
    useAuthStore.getState().clearSession();
  }

  if (!response.ok) {
    let detail = `Request failed with status ${response.status}`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) {
        detail = body.detail;
      }
    } catch {
      // keep fallback detail
    }
    throw new ApiClientError(detail, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

async function tryRefreshSession(refreshToken: string): Promise<boolean> {
  try {
    const resp = await fetch(`${getApiBaseUrl()}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!resp.ok) {
      return false;
    }
    const data = (await resp.json()) as AuthTokenResponse;
    useAuthStore.getState().setSession({
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      user: data.user,
    });
    return true;
  } catch {
    return false;
  }
}

export interface TraceFilterParams {
  search?: string;
  provider?: string;
  model?: string;
  status?: string;
  min_latency_ms?: number;
  limit?: number;
  offset?: number;
}

export const apiClient = {
  getLiveness: () => requestJson<LivenessResponse>("/health", undefined, { auth: false }),
  getReadiness: () =>
    requestJson<ReadinessResponse>("/api/v1/health", undefined, { auth: false }),

  register: (payload: {
    email: string;
    password: string;
    full_name: string;
    organization_name?: string;
  }) =>
    requestJson<AuthTokenResponse>(
      "/api/v1/auth/register",
      { method: "POST", body: JSON.stringify(payload) },
      { auth: false },
    ),

  login: (payload: { email: string; password: string }) =>
    requestJson<AuthTokenResponse>(
      "/api/v1/auth/login",
      { method: "POST", body: JSON.stringify(payload) },
      { auth: false },
    ),

  forgotPassword: (email: string) =>
    requestJson<{ message: string }>(
      "/api/v1/auth/forgot-password",
      { method: "POST", body: JSON.stringify({ email }) },
      { auth: false },
    ),

  getMe: () => requestJson<User>("/api/v1/auth/me"),
  updateMe: (full_name: string) =>
    requestJson<User>("/api/v1/auth/me", {
      method: "PATCH",
      body: JSON.stringify({ full_name }),
    }),

  listOrganizations: () => requestJson<Organization[]>("/api/v1/organizations"),
  createOrganization: (name: string) =>
    requestJson<Organization>("/api/v1/organizations", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),

  listProjects: (organizationId?: string) =>
    requestJson<Project[]>(
      organizationId
        ? `/api/v1/projects?organization_id=${encodeURIComponent(organizationId)}`
        : "/api/v1/projects",
    ),

  createProject: (payload: {
    organization_id: string;
    name: string;
    description?: string;
    capture_prompts?: boolean;
    redact_sensitive?: boolean;
  }) =>
    requestJson<Project>("/api/v1/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateProject: (
    projectId: string,
    payload: Partial<{
      name: string;
      description: string;
      capture_prompts: boolean;
      redact_sensitive: boolean;
      retention_days: number;
    }>,
  ) =>
    requestJson<Project>(`/api/v1/projects/${projectId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteProject: (projectId: string) =>
    requestJson<void>(`/api/v1/projects/${projectId}`, { method: "DELETE" }),

  listApiKeys: (projectId: string) =>
    requestJson<ApiKey[]>(`/api/v1/projects/${projectId}/api-keys`),

  createApiKey: (projectId: string, name: string) =>
    requestJson<ApiKey>(`/api/v1/projects/${projectId}/api-keys`, {
      method: "POST",
      body: JSON.stringify({ name }),
    }),

  revokeApiKey: (projectId: string, keyId: string) =>
    requestJson<ApiKey>(`/api/v1/projects/${projectId}/api-keys/${keyId}`, {
      method: "DELETE",
    }),

  listProviders: (projectId: string) =>
    requestJson<ProviderConfig[]>(`/api/v1/projects/${projectId}/providers`),

  upsertProvider: (
    projectId: string,
    payload: { provider: string; base_url: string; is_enabled: boolean },
  ) =>
    requestJson<ProviderConfig>(`/api/v1/projects/${projectId}/providers`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  listTraces: (projectId: string, params?: TraceFilterParams) => {
    const query = new URLSearchParams();
    if (params?.search) query.set("search", params.search);
    if (params?.provider) query.set("provider", params.provider);
    if (params?.model) query.set("model", params.model);
    if (params?.status) query.set("status", params.status);
    if (params?.min_latency_ms !== undefined) {
      query.set("min_latency_ms", String(params.min_latency_ms));
    }
    if (params?.limit) query.set("limit", String(params.limit));
    if (params?.offset) query.set("offset", String(params.offset));
    const qs = query.toString();
    return requestJson<TraceListResponse>(
      `/api/v1/projects/${projectId}/traces${qs ? `?${qs}` : ""}`,
    );
  },

  getTraceDetail: (projectId: string, traceId: string) =>
    requestJson<TraceDetailResponse>(
      `/api/v1/projects/${projectId}/traces/${traceId}`,
    ),

  recoverEvents: (projectId: string, since?: string) =>
    requestJson<TelemetryEvent[]>(
      `/api/v1/projects/${projectId}/events${
        since ? `?since=${encodeURIComponent(since)}` : ""
      }`,
    ),

  getGlobalAnalytics: (projectId?: string, days = 7) => {
    const query = new URLSearchParams({ days: String(days) });
    if (projectId) query.set("project_id", projectId);
    return requestJson<AnalyticsSummary>(
      `/api/v1/analytics/overview?${query.toString()}`,
    );
  },

  getProjectAnalytics: (projectId: string, days = 7) =>
    requestJson<AnalyticsSummary>(
      `/api/v1/projects/${projectId}/analytics?days=${days}`,
    ),

  listPricing: () => requestJson<ModelPricing[]>("/api/v1/pricing"),
  upsertPricing: (payload: {
    provider: string;
    model: string;
    input_cost_per_1m_usd: number;
    output_cost_per_1m_usd: number;
    cached_input_cost_per_1m_usd?: number | null;
  }) =>
    requestJson<ModelPricing>("/api/v1/pricing", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  getGpuMetrics: (simulate = false) =>
    requestJson<GpuMetricsResponse>(
      `/api/v1/gpu/metrics${simulate ? "?simulate=true" : ""}`,
    ),
};
