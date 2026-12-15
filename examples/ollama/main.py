"""Example: Tracing local Ollama inference through AgentXray (zero paid API keys)."""

import os
import httpx

AGENTXRAY_API_KEY = os.environ["AGENTXRAY_API_KEY"]
AGENTXRAY_URL = os.getenv("AGENTXRAY_URL", "http://localhost:8000")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2")

with httpx.Client(base_url=AGENTXRAY_URL, timeout=120.0) as client:
    response = client.post(
        "/v1/chat/completions",
        headers={
            "X-AgentXray-Key": AGENTXRAY_API_KEY,
            "X-AgentXray-Provider": "ollama",
        },
        json={
            "model": OLLAMA_MODEL,
            "messages": [{"role": "user", "content": "What is local-first AI?"}],
        },
    )
    response.raise_for_status()
    print(response.json()["choices"][0]["message"]["content"])
