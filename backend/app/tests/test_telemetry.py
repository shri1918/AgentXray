import asyncio
import sys
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import get_db
from app.main import create_app
from app.models.telemetry import Event
from app.services.broker import event_broker

# Add local SDK package path for integration testing
_SDK_PATH = str(Path(__file__).resolve().parents[3] / "sdk" / "python")
if _SDK_PATH not in sys.path:
    sys.path.insert(0, _SDK_PATH)

from agentxray import AgentXray  # noqa: E402


async def _provision(client: AsyncClient, email: str) -> tuple[str, str, str]:
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPass123!",
            "full_name": "Telemetry Tester",
            "organization_name": "Telemetry Org",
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
            json={"organization_id": orgs[0]["id"], "name": "Telemetry Project"},
        )
    ).json()
    key = (
        await client.post(
            f"/api/v1/projects/{proj['id']}/api-keys",
            headers=headers,
            json={"name": "sdk-key"},
        )
    ).json()
    return token, proj["id"], key["raw_key"]


@pytest.mark.asyncio
async def test_span_dedup_and_out_of_order_graph_reconstruction(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    token, project_id, api_key = await _provision(client, "spans@example.com")
    sdk_headers = {"X-AgentXray-Key": api_key}
    user_headers = {"Authorization": f"Bearer {token}"}

    # Send child span BEFORE parent span (out-of-order arrival)
    resp_child = await client.post(
        "/v1/spans",
        headers=sdk_headers,
        json={
            "trace_id": "trace-ooo-1",
            "trace_name": "rag-pipeline",
            "span_id": "span-child-1",
            "parent_span_id": "span-parent-1",
            "event_id": "evt-unique-1",
            "span_type": "database_query",
            "event_type": "database_query",
            "name": "pg-lookup",
            "status": "ok",
            "duration_ms": 14.5,
        },
    )
    assert resp_child.status_code == 202
    assert resp_child.json()["accepted_count"] == 1

    # Duplicate event_id should be deduplicated
    resp_dup = await client.post(
        "/v1/spans",
        headers=sdk_headers,
        json={
            "trace_id": "trace-ooo-1",
            "span_id": "span-child-1",
            "parent_span_id": "span-parent-1",
            "event_id": "evt-unique-1",
            "span_type": "database_query",
            "event_type": "database_query",
            "name": "pg-lookup",
            "status": "ok",
        },
    )
    assert resp_dup.status_code == 202
    assert resp_dup.json()["deduplicated_count"] == 1

    # Now send parent span later and finalize trace
    resp_parent = await client.post(
        "/v1/spans",
        headers=sdk_headers,
        json={
            "trace_id": "trace-ooo-1",
            "span_id": "span-parent-1",
            "event_id": "evt-unique-2",
            "span_type": "retrieval_completed",
            "event_type": "retrieval_completed",
            "name": "vector-search",
            "status": "ok",
            "duration_ms": 42.0,
            "finalize_trace": True,
        },
    )
    assert resp_parent.status_code == 202

    detail = await client.get(
        f"/api/v1/projects/{project_id}/traces/trace-ooo-1",
        headers=user_headers,
    )
    assert detail.status_code == 200
    body = detail.json()
    assert body["trace"]["status"] == "ok"
    edges = {(e["source"], e["target"]) for e in body["graph"]["edges"]}
    assert ("trace:trace-ooo-1", "span-parent-1") in edges
    assert ("span-parent-1", "span-child-1") in edges

    # Event recovery endpoint returns persisted events
    events_resp = await client.get(
        f"/api/v1/projects/{project_id}/events",
        headers=user_headers,
    )
    assert events_resp.status_code == 200
    assert len(events_resp.json()) >= 3

    all_db_events = list(
        (await db_session.scalars(select(Event).where(Event.event_uid == "evt-unique-1"))).all()
    )
    assert len(all_db_events) == 1


@pytest.mark.asyncio
async def test_otlp_ingestion_and_trace_filters(client: AsyncClient) -> None:
    token, project_id, api_key = await _provision(client, "otlp@example.com")
    otlp_payload = {
        "resourceSpans": [
            {
                "resource": {
                    "attributes": [
                        {"key": "service.name", "value": {"stringValue": "support-bot"}}
                    ]
                },
                "scopeSpans": [
                    {
                        "spans": [
                            {
                                "traceId": "otlp-trace-1",
                                "spanId": "otlp-span-1",
                                "name": "openai.chat",
                                "startTimeUnixNano": "1734200000000000000",
                                "endTimeUnixNano": "1734200000250000000",
                                "attributes": [
                                    {"key": "gen_ai.system", "value": {"stringValue": "openai"}},
                                    {"key": "gen_ai.request.model", "value": {"stringValue": "gpt-4o-mini"}},
                                    {"key": "gen_ai.usage.input_tokens", "value": {"intValue": 30}},
                                    {"key": "gen_ai.usage.output_tokens", "value": {"intValue": 12}},
                                ],
                                "status": {"code": 1},
                            }
                        ]
                    }
                ],
            }
        ]
    }
    ingest = await client.post(
        "/v1/otlp/v1/traces",
        headers={"X-AgentXray-Key": api_key},
        json=otlp_payload,
    )
    assert ingest.status_code == 202
    assert "otlp-trace-1" in ingest.json()["trace_ids"]

    listed = await client.get(
        f"/api/v1/projects/{project_id}/traces",
        headers={"Authorization": f"Bearer {token}"},
        params={"provider": "openai", "search": "support-bot"},
    )
    assert listed.status_code == 200
    assert listed.json()["total"] == 1
    assert listed.json()["items"][0]["model"] == "gpt-4o-mini"


@pytest.mark.asyncio
async def test_python_sdk_async_and_parallel_spans(client: AsyncClient) -> None:
    token, project_id, api_key = await _provision(client, "sdk@example.com")
    app = client._transport.app  # type: ignore[attr-defined]

    ax = AgentXray(
        api_key=api_key,
        endpoint="http://test",
        async_transport=ASGITransport(app=app),
    )

    @ax.trace_fn("rerank_docs", span_type="retrieval_completed")
    async def rerank() -> str:
        return "reranked"

    async with ax.atrace("customer-question") as root:
        assert ax.current_trace_id() == root.trace_id
        headers = ax.proxy_headers()
        assert headers["X-AgentXray-Trace-Id"] == root.trace_id

        async def _branch(name: str) -> None:
            async with ax.aspan(name, span_type="retrieval_started") as s:
                s.set_output({"hits": 3})

        await asyncio.gather(_branch("vector-search"), _branch("sql-lookup"), rerank())

    detail = await client.get(
        f"/api/v1/projects/{project_id}/traces/{root.trace_id}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert detail.status_code == 200
    body = detail.json()
    span_names = {s["name"] for s in body["spans"]}
    assert {"customer-question", "vector-search", "sql-lookup", "rerank_docs"}.issubset(
        span_names
    )


def test_websocket_auth_and_live_broadcast(test_engine) -> None:
    app = create_app()
    session_factory = async_sessionmaker(
        bind=test_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )

    async def _override_get_db():
        async with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    app.state.session_factory = session_factory

    with TestClient(app) as sync_client:
        reg = sync_client.post(
            "/api/v1/auth/register",
            json={
                "email": "ws@example.com",
                "password": "StrongPass123!",
                "full_name": "WS User",
                "organization_name": "WS Org",
            },
        ).json()
        token = reg["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        orgs = sync_client.get("/api/v1/organizations", headers=headers).json()
        proj = sync_client.post(
            "/api/v1/projects",
            headers=headers,
            json={"organization_id": orgs[0]["id"], "name": "WS Project"},
        ).json()
        api_key = sync_client.post(
            f"/api/v1/projects/{proj['id']}/api-keys",
            headers=headers,
            json={"name": "ws-key"},
        ).json()["raw_key"]

        # Unauthenticated WebSocket connection is rejected
        with pytest.raises(Exception):
            with sync_client.websocket_connect(f"/ws/projects/{proj['id']}"):
                pass

        # Authenticated WebSocket receives live event when /v1/spans is ingested
        with sync_client.websocket_connect(
            f"/ws/projects/{proj['id']}?token={token}"
        ) as ws:
            connected_msg = ws.receive_json()
            assert connected_msg["type"] == "connected"

            ws.send_text("ping")
            assert ws.receive_json()["type"] == "pong"

            ingest = sync_client.post(
                "/v1/spans",
                headers={"X-AgentXray-Key": api_key},
                json={
                    "trace_id": "ws-trace-1",
                    "name": "live-step",
                    "span_type": "custom_span",
                },
            )
            assert ingest.status_code == 202
            msg = ws.receive_json()
            assert msg["type"] == "telemetry_event"
            assert msg["data"]["trace_id"] == "ws-trace-1"
