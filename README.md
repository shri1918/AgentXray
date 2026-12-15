# AgentXray

**Chrome DevTools for AI Applications** — An open-source, zero-config, real-time visual observability and debugging platform for LLM applications, RAG pipelines, AI agents, tool calls, and local GPU inference.

```mermaid
flowchart LR
    App["AI Application (OpenAI / Anthropic / Gemini / Ollama / vLLM)"]
    SDK["AgentXray Python SDK & OTLP"]
    Proxy["FastAPI Universal LLM Proxy (/v1/chat/completions, /v1/messages)"]
    Ingest["Telemetry Ingestion (/v1/spans, /v1/otlp/v1/traces)"]
    DB[("SQLite (Local) / PostgreSQL")]
    Broker["Event Broker (In-Memory / Redis Interface)"]
    WS["Project WebSockets (/ws/projects/{id})"]
    UI["Next.js Dashboard (React Flow + Dagre + Recharts)"]

    App -->|"Base URL + X-AgentXray-Key"| Proxy
    App -.->|"Custom Spans"| SDK --> Ingest
    Proxy -->|"Zero-Buffer SSE + Async Capture"| DB
    Proxy --> Broker
    Ingest --> DB
    Ingest --> Broker
    Broker --> WS --> UI
    DB -->|"HTTP Recovery & Analytics"| UI
```

## Features

- **Universal LLM Proxy:** OpenAI-compatible (`/v1/chat/completions` for OpenAI, Ollama, vLLM, Gemini) and Anthropic-compatible (`/v1/messages`) with zero-buffer SSE streaming, TTFT measurement, tokens/sec, and incremental tool-call capture.
- **SDK & OpenTelemetry Ingestion:** `POST /v1/spans`, `POST /v1/otlp/v1/traces`, and lightweight `agentxray` Python SDK (`trace`, `span`, `atrace`, `aspan`, `@trace_fn`) with `contextvars` propagation.
- **Live Execution Graphs:** Dynamic React Flow + Dagre parent-child DAG reconstruction resilient to out-of-order span arrivals, paired with a tabbed Span Inspector (`Overview`, `Input`, `Output`, `Metadata`, `Raw JSON`).
- **Multi-Tenant Platform & Security:** Argon2id passwords, JWT access/refresh tokens, organizations with RBAC, isolated projects, SHA-256 hashed `ax_live_*` API keys, automatic secret redaction, retention cleanup, and audit logs.
- **Cost, Latency & GPU Telemetry:** USD/INR model pricing registry, P95 latency & error analytics, and `pynvml` NVIDIA GPU telemetry with explicit local simulator fallback.

## Quick Start

See [docs/local-installation.md](docs/local-installation.md), [docs/architecture.md](docs/architecture.md), [docs/python-sdk-and-integrations.md](docs/python-sdk-and-integrations.md), [docs/centralized-deployment.md](docs/centralized-deployment.md), and [docs/security-and-troubleshooting.md](docs/security-and-troubleshooting.md).

```bash
# 1. Start backend
cd backend && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt && alembic upgrade head
uvicorn app.main:app --reload --port 8000

# 2. Start frontend (new terminal)
cd frontend && npm install && npm run dev
```

## License

MIT License — see [LICENSE](LICENSE).
