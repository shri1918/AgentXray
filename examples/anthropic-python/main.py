"""Example: Tracing Anthropic Messages API calls through AgentXray."""

import os
import httpx

ANTHROPIC_API_KEY = os.environ["ANTHROPIC_API_KEY"]
AGENTXRAY_API_KEY = os.environ["AGENTXRAY_API_KEY"]
AGENTXRAY_URL = os.getenv("AGENTXRAY_URL", "http://localhost:8000")

with httpx.Client(base_url=AGENTXRAY_URL, timeout=60.0) as client:
    response = client.post(
        "/v1/messages",
        headers={
            "X-AgentXray-Key": AGENTXRAY_API_KEY,
            "x-api-key": ANTHROPIC_API_KEY,
            "anthropic-version": "2023-06-01",
        },
        json={
            "model": "claude-3-5-sonnet-20241022",
            "max_tokens": 256,
            "messages": [{"role": "user", "content": "Summarize RAG observability."}],
        },
    )
    response.raise_for_status()
    print(response.json())
