# Security, Privacy, and Troubleshooting

## Security & Privacy Model
- **User vs. App Credentials:** Platform users authenticate via Argon2id + JWT; AI apps authenticate exclusively via SHA-256 hashed `ax_live_*` keys.
- **Provider API Keys:** Forwarded upstream per request; never persisted in traces, spans, events, or logs.
- **Redaction & Prompt Capture:** `capture_prompts` and `redact_sensitive` are configurable per project. Secret tokens (`Bearer ...`, `sk-...`, `ax_live_...`) are automatically masked before persistence.
- **Multi-Tenant Isolation:** Every trace, span, event, key, and analytics query is scoped to `project_id` and verified against organization membership.

## Troubleshooting
- **`401 Missing AgentXray project API key`**: Pass `X-AgentXray-Key: ax_live_...` on proxy and `/v1/spans` requests.
- **No GPU detected**: Hosts without NVIDIA drivers automatically run in labeled Simulator Mode (`is_simulated: true`).
- **WebSocket shows disconnected**: Confirm `NEXT_PUBLIC_WS_BASE_URL` matches your FastAPI host (`ws://localhost:8000`) and that your JWT session has not expired.
