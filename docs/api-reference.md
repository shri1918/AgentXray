# AgentXray API Reference

## Authentication Schemes

1. **Platform User Endpoints (`/api/v1/*`, `/ws/projects/*`):**
   - Header: `Authorization: Bearer <access_jwt>`
   - Obtain tokens via `POST /api/v1/auth/register` or `POST /api/v1/auth/login`, and refresh via `POST /api/v1/auth/refresh`.
2. **Application Proxy & Telemetry Endpoints (`/v1/*`):**
   - Header: `X-AgentXray-Key: ax_live_<secret>` (or `Authorization: Bearer ax_live_<secret>` when no upstream Bearer key is needed).
   - Never pass user passwords or user JWTs for application telemetry.

## Health
- `GET /health` — Process liveness check.
- `GET /api/v1/health` — Readiness check (`database_connected`, `storage_backend`, `version`).

## Auth & Organizations
- `POST /api/v1/auth/register` — Register user + default organization.
- `POST /api/v1/auth/login` — Authenticate and issue JWT pair.
- `POST /api/v1/auth/refresh` — Rotate JWT pair from refresh token.
- `GET /api/v1/auth/me` | `PATCH /api/v1/auth/me` — Read/update user profile.
- `POST /api/v1/auth/change-password` — Update password.
- `GET /api/v1/organizations` | `POST /api/v1/organizations` — List or create organizations.
- `GET/POST /api/v1/organizations/{organization_id}/members` — List or add members.
- `PATCH /api/v1/organizations/{organization_id}/members/{member_id}` — Update member RBAC role.

## Projects, API Keys & Providers
- `GET/POST /api/v1/projects` — List or create isolated projects.
- `GET/PATCH/DELETE /api/v1/projects/{project_id}` — Read, update privacy/retention, or delete project.
- `GET/POST /api/v1/projects/{project_id}/api-keys` — List masked keys or generate new `ax_live_*` key (shown once).
- `DELETE /api/v1/projects/{project_id}/api-keys/{key_id}` — Revoke an API key.
- `GET/PUT /api/v1/projects/{project_id}/providers` — Configure upstream base URLs (`openai`, `anthropic`, `gemini`, `ollama`, `vllm`).
- `GET /api/v1/projects/{project_id}/audit-logs` — Inspect project administrative audit trail.

## Universal LLM Proxy
- `POST /v1/chat/completions` — OpenAI-compatible proxy (also supports `X-AgentXray-Provider: ollama | vllm | gemini`). Optional headers: `X-AgentXray-Base-URL`, `X-AgentXray-Trace-Id`, `X-AgentXray-Parent-Span-Id`, `X-AgentXray-Trace-Name`.
- `POST /v1/messages` — Anthropic Messages API proxy (streaming SSE + `tool_use` blocks).

## Telemetry Ingestion & Queries
- `POST /v1/spans` — Ingest single span or `{ "spans": [...] }` batch.
- `POST /v1/otlp/v1/traces` (alias `POST /v1/traces`) — Ingest OTLP/HTTP JSON trace payloads.
- `GET /api/v1/projects/{project_id}/traces` — Search/filter traces (`search`, `provider`, `model`, `status`, `min_latency_ms`, `max_latency_ms`, `start_date`, `end_date`).
- `GET /api/v1/projects/{project_id}/traces/{trace_id}` — Full trace + spans + events + DAG graph.
- `GET /api/v1/projects/{project_id}/events?since=...` — Recover missed telemetry events over HTTP.
- `WS /ws/projects/{project_id}?token=<access_jwt>` — Real-time project-scoped telemetry stream.

## Analytics, Pricing & GPU
- `GET /api/v1/analytics/overview` | `GET /api/v1/projects/{project_id}/analytics` — Request volume, P95 latency, tokens, cost, top expensive/slowest traces.
- `GET/PUT /api/v1/pricing` — Read or customize USD per-1M-token pricing registry.
- `GET /api/v1/gpu/metrics?simulate=false` — Real `pynvml` NVIDIA metrics or explicit simulator telemetry.
