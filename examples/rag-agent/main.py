"""Example: End-to-end RAG agent instrumented with AgentXray Python SDK + Proxy."""

import os
import httpx
from agentxray import AgentXray

ax = AgentXray(
    api_key=os.environ["AGENTXRAY_API_KEY"],
    endpoint=os.getenv("AGENTXRAY_URL", "http://localhost:8000"),
)

with ax.trace("customer-question") as trace:
    with ax.span("vector-search", span_type="retrieval_completed", input={"query": "refund policy"}) as rag:
        docs = ["Refunds are supported within 30 days of purchase."]
        rag.set_output({"hits": len(docs), "docs": docs})

    with ax.span("database-query", span_type="database_query", input={"table": "orders"}) as db:
        order_status = {"order_id": "ORD-101", "eligible": True}
        db.set_output(order_status)

    with httpx.Client(base_url=ax.endpoint, timeout=60.0) as client:
        resp = client.post(
            "/v1/chat/completions",
            headers={
                **ax.proxy_headers(),
                "X-AgentXray-Provider": os.getenv("LLM_PROVIDER", "ollama"),
                "Authorization": f"Bearer {os.getenv('OPENAI_API_KEY', 'ollama')}",
            },
            json={
                "model": os.getenv("LLM_MODEL", "llama3.2"),
                "messages": [
                    {"role": "system", "content": f"Policy: {docs[0]} | Order: {order_status}"},
                    {"role": "user", "content": "Am I eligible for a refund?"},
                ],
            },
        )
        print("Trace ID:", trace.trace_id, "Status:", resp.status_code)
