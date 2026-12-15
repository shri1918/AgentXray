import json

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.telemetry import Span, Trace


async def _setup_project_and_key(client: AsyncClient, email: str) -> tuple[str, str, str]:
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPass123!",
            "full_name": "Proxy Tester",
            "organization_name": "Proxy Lab",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    orgs = (await client.get("/api/v1/organizations", headers=headers)).json()
    proj = (
        await client.post(
            "/api/v1/projects",
            headers=headers,
            json={"organization_id": orgs[0]["id"], "name": "LLM Proxy Project"},
        )
    ).json()
    key_resp = (
        await client.post(
            f"/api/v1/projects/{proj['id']}/api-keys",
            headers=headers,
            json={"name": "proxy-key"},
        )
    ).json()
    return token, proj["id"], key_resp["raw_key"]


@pytest.mark.asyncio
async def test_openai_proxy_non_streaming_and_tool_calls(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    _token, project_id, api_key = await _setup_project_and_key(client, "oai@example.com")

    captured_headers: dict[str, str] = {}

    def _mock_handler(request: httpx.Request) -> httpx.Response:
        nonlocal captured_headers
        captured_headers = dict(request.headers)
        return httpx.Response(
            200,
            json={
                "id": "chatcmpl-123",
                "object": "chat.completion",
                "model": "gpt-4o-mini",
                "choices": [
                    {
                        "index": 0,
                        "finish_reason": "tool_calls",
                        "message": {
                            "role": "assistant",
                            "content": None,
                            "tool_calls": [
                                {
                                    "id": "call_abc",
                                    "type": "function",
                                    "function": {
                                        "name": "search_docs",
                                        "arguments": '{"query":"agentxray"}',
                                    },
                                }
                            ],
                        },
                    }
                ],
                "usage": {
                    "prompt_tokens": 100,
                    "completion_tokens": 40,
                    "prompt_tokens_details": {"cached_tokens": 20},
                },
            },
        )

    transport = httpx.MockTransport(_mock_handler)
    app = client._transport.app  # type: ignore[attr-defined]
    async with httpx.AsyncClient(transport=transport) as mock_client:
        app.state.proxy_http_client = mock_client
        resp = await client.post(
            "/v1/chat/completions",
            headers={
                "X-AgentXray-Key": api_key,
                "Authorization": "Bearer sk-test-secret-openai-key-1234567890",
            },
            json={
                "model": "gpt-4o-mini",
                "messages": [{"role": "user", "content": "Search docs for agentxray"}],
            },
        )

    assert resp.status_code == 200
    assert resp.json()["id"] == "chatcmpl-123"
    # Upstream received user's OpenAI key, NOT AgentXray key
    assert "x-agentxray-key" not in {k.lower() for k in captured_headers}
    assert captured_headers.get("authorization") == "Bearer sk-test-secret-openai-key-1234567890"

    traces = list((await db_session.scalars(select(Trace).where(Trace.project_id == project_id))).all())
    assert len(traces) == 1
    trace = traces[0]
    assert trace.status == "ok"
    assert trace.provider == "openai"
    assert trace.model == "gpt-4o-mini"
    assert trace.input_tokens == 100
    assert trace.output_tokens == 40
    assert trace.estimated_cost_usd is not None and trace.estimated_cost_usd > 0

    spans = list((await db_session.scalars(select(Span).where(Span.trace_id == trace.id))).all())
    span_types = {s.span_type for s in spans}
    assert "llm_request" in span_types
    assert "tool_call" in span_types


@pytest.mark.asyncio
async def test_openai_proxy_streaming_sse(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    _token, project_id, api_key = await _setup_project_and_key(client, "stream_oai@example.com")

    sse_chunks = [
        b'data: {"id":"1","model":"gpt-4o-mini","choices":[{"index":0,"delta":{"role":"assistant","content":"Hello"}}]}\n\n',
        b'data: {"id":"1","model":"gpt-4o-mini","choices":[{"index":0,"delta":{"content":" world"},"finish_reason":null}]}\n\n',
        b'data: {"id":"1","model":"gpt-4o-mini","choices":[{"index":0,"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":12,"completion_tokens":2}}\n\n',
        b"data: [DONE]\n\n",
    ]

    class _MockStream(httpx.AsyncByteStream):
        async def __aiter__(self):
            for chunk in sse_chunks:
                yield chunk

    def _mock_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            headers={"content-type": "text/event-stream"},
            stream=_MockStream(),
        )

    app = client._transport.app  # type: ignore[attr-defined]
    async with httpx.AsyncClient(transport=httpx.MockTransport(_mock_handler)) as mock_client:
        app.state.proxy_http_client = mock_client
        resp = await client.post(
            "/v1/chat/completions",
            headers={"X-AgentXray-Key": api_key, "Authorization": "Bearer sk-test-123"},
            json={
                "model": "gpt-4o-mini",
                "stream": True,
                "messages": [{"role": "user", "content": "Say hello"}],
            },
        )

    assert resp.status_code == 200
    assert "data: [DONE]" in resp.text
    trace_id = resp.headers["X-AgentXray-Trace-Id"]

    trace = await db_session.scalar(select(Trace).where(Trace.id == trace_id, Trace.project_id == project_id))
    assert trace is not None
    assert trace.status == "ok"
    assert trace.input_tokens == 12
    assert trace.output_tokens == 2

    span = await db_session.scalar(select(Span).where(Span.trace_id == trace_id))
    assert span is not None
    assert span.ttft_ms is not None and span.ttft_ms >= 0
    assert span.output_json["content"] == "Hello world"


@pytest.mark.asyncio
async def test_anthropic_proxy_streaming_and_tool_use(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    _token, project_id, api_key = await _setup_project_and_key(client, "claude@example.com")

    anthropic_events = [
        b'event: message_start\ndata: {"type":"message_start","message":{"id":"msg_1","model":"claude-3-5-sonnet-20241022","usage":{"input_tokens":25}}}\n\n',
        b'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"toolu_1","name":"get_weather","input":{}}}\n\n',
        b'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"input_json_delta","partial_json":"{\\"city\\":\\"Pune\\"}"}}\n\n',
        b'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"tool_use"},"usage":{"output_tokens":18}}\n\n',
        b'event: message_stop\ndata: {"type":"message_stop"}\n\n',
    ]

    class _MockStream(httpx.AsyncByteStream):
        async def __aiter__(self):
            for chunk in anthropic_events:
                yield chunk

    def _mock_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            headers={"content-type": "text/event-stream"},
            stream=_MockStream(),
        )

    app = client._transport.app  # type: ignore[attr-defined]
    async with httpx.AsyncClient(transport=httpx.MockTransport(_mock_handler)) as mock_client:
        app.state.proxy_http_client = mock_client
        resp = await client.post(
            "/v1/messages",
            headers={"X-AgentXray-Key": api_key, "x-api-key": "sk-ant-test-key"},
            json={
                "model": "claude-3-5-sonnet-20241022",
                "stream": True,
                "max_tokens": 256,
                "messages": [{"role": "user", "content": "Weather in Pune?"}],
            },
        )

    assert resp.status_code == 200
    trace_id = resp.headers["X-AgentXray-Trace-Id"]
    trace = await db_session.scalar(select(Trace).where(Trace.id == trace_id, Trace.project_id == project_id))
    assert trace is not None
    assert trace.provider == "anthropic"
    assert trace.input_tokens == 25
    assert trace.output_tokens == 18

    spans = list((await db_session.scalars(select(Span).where(Span.trace_id == trace_id))).all())
    tool_spans = [s for s in spans if s.span_type == "tool_call"]
    assert len(tool_spans) == 1
    assert tool_spans[0].name == "get_weather"
    assert tool_spans[0].input_json["arguments"] == {"city": "Pune"}


@pytest.mark.asyncio
async def test_unsupported_proxy_endpoint_returns_501(client: AsyncClient) -> None:
    _token, _project_id, api_key = await _setup_project_and_key(client, "unsup@example.com")
    resp = await client.post(
        "/v1/embeddings",
        headers={"X-AgentXray-Key": api_key},
        json={"model": "text-embedding-3-small", "input": "hello"},
    )
    assert resp.status_code == 501
