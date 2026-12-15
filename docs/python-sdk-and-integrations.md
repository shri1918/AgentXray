# Python SDK & Integrations Guide

## Install the AgentXray SDK

```bash
pip install -e ./sdk/python
```

## Tracing Custom RAG & Agent Functions

```python
from agentxray import AgentXray

ax = AgentXray(api_key="ax_live_xxx", endpoint="http://localhost:8000")

@ax.trace_fn("rerank", span_type="retrieval_completed")
def rerank_documents(docs: list[str]) -> list[str]:
    return docs[:3]

with ax.trace("customer-question"):
    with ax.span("vector-search", span_type="retrieval_started"):
        hits = ["doc1", "doc2", "doc3", "doc4"]
    top = rerank_documents(hits)
```

## Connecting OpenAI, Anthropic, and Ollama

- **OpenAI:** Set `base_url="http://localhost:8000/v1"` and pass `X-AgentXray-Key: ax_live_xxx` (or `ax.proxy_headers()`). Keep your real `OPENAI_API_KEY` in `Authorization`.
- **Anthropic:** Send `POST http://localhost:8000/v1/messages` with `x-api-key: <your_anthropic_key>` and `X-AgentXray-Key: ax_live_xxx`.
- **Ollama:** Send to `http://localhost:8000/v1/chat/completions` with header `X-AgentXray-Provider: ollama` and `X-AgentXray-Key: ax_live_xxx`.
- **OpenTelemetry OTLP:** Export JSON traces to `POST http://localhost:8000/v1/otlp/v1/traces` with `X-AgentXray-Key: ax_live_xxx`.
