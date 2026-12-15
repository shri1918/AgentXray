"""Example: Tracing OpenAI Python SDK calls through the AgentXray proxy."""

import os
from openai import OpenAI

# Consumed by your application to authenticate upstream OpenAI:
OPENAI_API_KEY = os.environ["OPENAI_API_KEY"]
# Consumed by AgentXray to route telemetry to your project:
AGENTXRAY_API_KEY = os.environ["AGENTXRAY_API_KEY"]
AGENTXRAY_PROXY_URL = os.getenv("AGENTXRAY_PROXY_URL", "http://localhost:8000/v1")

client = OpenAI(
    api_key=OPENAI_API_KEY,
    base_url=AGENTXRAY_PROXY_URL,
    default_headers={"X-AgentXray-Key": AGENTXRAY_API_KEY},
)

stream = client.chat.completions.create(
    model="gpt-4o-mini",
    stream=True,
    messages=[{"role": "user", "content": "Explain SSE streaming in two sentences."}],
)

for chunk in stream:
    delta = chunk.choices[0].delta.content if chunk.choices else None
    if delta:
        print(delta, end="", flush=True)
print()
