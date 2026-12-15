# AgentXray Architecture & Implementation Blueprint

## 1. Current Repository Assessment

The cloned repository (`https://github.com/shri1918/AgentXray.git`) was an empty Git repository (`main` branch, zero prior commits, no existing files). No legacy code, configuration, or conflicting conventions existed prior to Phase 1 initialization.

Local environment verified during initialization:
- Python 3.14.6 (`/usr/local/bin/pip3`)
- Node.js v25.2.1 (`npm` 11.6.2)

## 2. Proposed Final Architecture

AgentXray is structured as a modular, local-first monorepo with strict separation between the backend control/data plane, the Next.js visualization frontend, and the instrumentation SDK.

```mermaid
flowchart TB
    subgraph ClientApp["Developer AI Application"]
        LLMClient["OpenAI / Anthropic / Ollama / vLLM Client"]
        AgentCode["Python Agent / RAG Pipeline"]
        AXSDK["AgentXray Python SDK + OTel"]
    end

    subgraph Backend["FastAPI Backend (:8000)"]
        ProxyAPI["Universal LLM Proxy (/v1/chat/completions, /v1/messages)"]
        IngestAPI["Telemetry Ingestion (/v1/spans, /v1/otlp)"]
        ControlAPI["Platform REST API (/api/v1/auth, /orgs, /projects, /traces, /analytics, /gpu)"]
        WSGateway["WebSocket Engine (/ws/projects/{project_id})"]
        Providers["Provider Adapters (OpenAI, Anthropic, Gemini, Ollama, vLLM)"]
        Services["Core Services (Trace, Event, Cost, Token, GPU)"]
        Broker["Event Broker Interface (In-Memory / Redis)"]
    end

    subgraph Storage["Persistence"]
        DB[("SQLite (aiosqlite) / PostgreSQL (asyncpg)")]
    end

    subgraph Frontend["Next.js Web Platform (:3000)"]
        AuthUI["Auth & Onboarding"]
        DashUI["Dashboard & Analytics (Recharts)"]
        GraphUI["Live Execution Graph (React Flow + Dagre)"]
        InspectorUI["Span / Node Inspector"]
    end

    LLMClient -->|"Base URL -> AgentXray"| ProxyAPI
    ProxyAPI --> Providers -->|"Upstream Streaming SSE"| Upstream["External / Local LLM Providers"]
    ProxyAPI --> Services
    AgentCode --> AXSDK --> IngestAPI --> Services
    Services --> DB
    Services --> Broker --> WSGateway --> GraphUI
    ControlAPI --> DB
    Frontend <-->|"REST + JWT"| ControlAPI
```

### Key Architectural Decisions
1. **Zero-buffer Streaming Proxy**: `httpx.AsyncClient` streams upstream SSE chunks directly to the caller via `StreamingResponse` while tapping chunk metadata asynchronously (time-to-first-token, tool call deltas, finish reasons, usage).
2. **Event-Sourced Parent-Child Span Graph**: Spans and events are stored with `trace_id`, `span_id`, `parent_span_id`, and `event_id` (for idempotent deduplication), allowing out-of-order ingestion to reconstruct the full DAG dynamically.
3. **Dual-Mode Persistence**: Defaults to async SQLite (`aiosqlite`) with zero external infrastructure; switches cleanly to PostgreSQL (`asyncpg`) via `DATABASE_URL` and Alembic migrations.
4. **Broker Abstraction**: `EventBroker` protocol uses an in-memory fan-out broadcaster in standalone mode and supports swapping in a Redis pub/sub adapter for multi-worker deployments without changing API handlers.
5. **Strict Multi-Tenant Isolation**: Every project-scoped query filters by `project_id` and verifies organization membership or hashed project API key ownership.

## 3. Implementation Plan

| Phase | Scope | Key Deliverables |
| --- | --- | --- |
| **Phase 1 — Foundation** | Monorepo, FastAPI, Next.js, DB, Health | Repository skeleton, SQLAlchemy async engine, Alembic config, core models, `/health` & `/api/v1/health`, Next.js `#060F20` shell + live health check, Phase 1 tests |
| **Phase 2 — Auth & Projects** | Users, Orgs, Projects, RBAC, Keys | Argon2 password hashing, JWT access/refresh tokens, org memberships, project CRUD, hashed `ax_live_*` API keys, audit logs |
| **Phase 3 — Universal Proxy** | OpenAI & Anthropic compatible proxy | Provider adapter interface (OpenAI, Anthropic, Gemini, Ollama, vLLM), SSE streaming tap, tool-call parsing, cancellation/timeouts |
| **Phase 4 — Telemetry Engine** | Spans, SDK, OTLP, WebSockets | `POST /v1/spans`, `POST /v1/otlp`, Python SDK (`agentxray` context managers + `@trace`), deduplication, `/ws/projects/{id}` |
| **Phase 5 — Visualization** | Full Web Platform UI | Login/Register, Dashboard, Projects & Onboarding, Live Trace list/filters, React Flow + Dagre execution graph, Inspector tabs |
| **Phase 6 — Analytics & GPU** | Tokens, Costs, Latency, GPU | Pricing registry (USD/INR), actual vs estimated tagging, P95 latency, `pynvml` GPU telemetry + simulator fallback |
| **Phase 7 — Hardening** | Security, Perf, Docs, Scripts | Rate limiting, redaction rules, retention cleanup, full integration tests, Docker Compose, quick-start scripts & guides |

## 4. Dependencies

### Backend (`backend/requirements.txt`)
- **Web & Proxy**: `fastapi`, `uvicorn[standard]`, `httpx`, `websockets`, `python-multipart`
- **Data & Migrations**: `pydantic`, `pydantic-settings`, `sqlalchemy[asyncio]`, `aiosqlite`, `alembic` (plus optional `asyncpg` for PostgreSQL)
- **Security**: `argon2-cffi`, `PyJWT`
- **Telemetry & GPU** (introduced cleanly across phases): `opentelemetry-sdk`, `opentelemetry-proto`, `pynvml`
- **Testing**: `pytest`, `pytest-asyncio`, `pytest-httpx`

### Frontend (`frontend/package.json`)
- **Framework**: `next`, `react`, `react-dom`, `typescript`
- **Styling & Icons**: `tailwindcss`, `@tailwindcss/postcss`, `lucide-react`
- **Data & State**: `@tanstack/react-query`, `zustand`
- **Visualization** (Phases 5–6): `@xyflow/react`, `@dagrejs/dagre`, `recharts`

### Python SDK (`sdk/python/pyproject.toml`)
- Zero heavy runtime dependencies: `httpx`, `typing-extensions` (with async contextvars trace propagation).

## 5. Database Schema

```mermaid
erDiagram
    organizations ||--o{ organization_members : has
    users ||--o{ organization_members : joins
    organizations ||--o{ projects : owns
    projects ||--o{ project_api_keys : issues
    projects ||--o{ provider_configs : configures
    projects ||--o{ traces : records
    traces ||--o{ spans : contains
    spans ||--o{ events : emits
    projects ||--o{ audit_logs : logs

    users {
        string id PK
        string email UK
        string password_hash
        string full_name
        boolean is_active
        datetime created_at
    }
    organizations {
        string id PK
        string name
        string slug UK
        datetime created_at
    }
    organization_members {
        string id PK
        string organization_id FK
        string user_id FK
        string role
        datetime created_at
    }
    projects {
        string id PK
        string organization_id FK
        string name
        string slug
        boolean capture_prompts
        boolean redact_sensitive
        integer retention_days
        datetime created_at
    }
    project_api_keys {
        string id PK
        string project_id FK
        string name
        string key_prefix
        string key_hash UK
        datetime last_used_at
        datetime revoked_at
        datetime created_at
    }
    traces {
        string id PK
        string organization_id FK
        string project_id FK
        string name
        string status
        string provider
        string model
        datetime started_at
        datetime ended_at
        float duration_ms
        integer input_tokens
        integer output_tokens
        float estimated_cost_usd
        boolean tokens_estimated
        json metadata_json
    }
    spans {
        string id PK
        string trace_id FK
        string parent_span_id
        string project_id FK
        string span_type
        string name
        string status
        string provider
        string model
        datetime started_at
        datetime ended_at
        float duration_ms
        float ttft_ms
        json input_json
        json output_json
        json metadata_json
        string error_message
    }
    events {
        string id PK
        string event_uid UK
        string trace_id FK
        string span_id FK
        string project_id FK
        string event_type
        datetime timestamp
        json payload_json
    }
```

## 6. API Endpoint Design

### Health & System (Phase 1)
- `GET /health` — Lightweight liveness probe.
- `GET /api/v1/health` — Detailed readiness probe (database check, storage backend, version).

### Authentication & Organization Management (Phase 2)
- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`
- `GET/POST /api/v1/organizations`, `GET/POST /api/v1/organizations/{org_id}/members`
- `GET/POST/PATCH/DELETE /api/v1/projects`, `GET/POST/DELETE /api/v1/projects/{project_id}/api-keys`, `PUT /api/v1/projects/{project_id}/providers`

### Universal LLM Proxy & Telemetry (Phases 3–4)
- `POST /v1/chat/completions` — OpenAI-compatible proxy (streaming + non-streaming).
- `POST /v1/messages` — Anthropic-compatible proxy (streaming + non-streaming).
- `POST /v1/spans` — Custom SDK span ingestion.
- `POST /v1/otlp/v1/traces` — OpenTelemetry OTLP/HTTP trace ingestion.
- `WS /ws/projects/{project_id}` — Authenticated real-time event stream.

### Observability, Analytics & GPU (Phases 5–6)
- `GET /api/v1/projects/{project_id}/traces` — Filterable, paginated trace list.
- `GET /api/v1/projects/{project_id}/traces/{trace_id}` — Full trace + reconstructed span tree/graph.
- `GET /api/v1/projects/{project_id}/analytics/summary`, `/timeseries`, `/models`, `/expensive`, `/slowest`
- `GET/PUT /api/v1/pricing` — Model pricing registry (USD / INR).
- `GET /api/v1/gpu/metrics` — Real (`pynvml`) or explicitly labeled simulated GPU metrics.

## 7. Security Considerations

1. **Key Separation**: User authentication uses Argon2id + short-lived JWTs; application telemetry uses project-scoped `ax_live_*` keys stored exclusively as SHA-256 hashes (raw secret displayed once at creation).
2. **Upstream Provider Credentials**: Passed by caller via headers or stored encrypted at rest; never logged, never returned in trace payloads or WebSocket broadcasts.
3. **Tenant Isolation**: Every data access path validates `project_id` ownership against the authenticated user's `organization_members` role or the incoming `ax_live_*` key's `project_id`.
4. **Payload Bounds & Redaction**: Max request payload guards, configurable prompt/response capture toggle per project, and automatic redaction of authorization headers, bearer tokens, and common secret patterns before persistence.
5. **CORS & WebSockets**: Explicit origin allowlist in configuration; WebSocket handshake verifies JWT or session token and organization membership before subscribing to `project_id`.
