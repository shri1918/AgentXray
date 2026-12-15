from datetime import UTC, datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.telemetry import Trace
from app.services.cost_service import calculate_cost_usd
from app.services.gpu_service import get_gpu_metrics
from app.services.retention_service import purge_expired_traces


@pytest.mark.asyncio
async def test_cost_calculation_and_pricing_registry(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "cost@example.com",
            "password": "StrongPass123!",
            "full_name": "Cost Tester",
            "organization_name": "Cost Org",
        },
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # Default pricing is seeded on GET /api/v1/pricing
    pricing_list = await client.get("/api/v1/pricing", headers=headers)
    assert pricing_list.status_code == 200
    assert any(p["model"] == "gpt-4o" for p in pricing_list.json())

    # Upsert custom pricing
    put_resp = await client.put(
        "/api/v1/pricing",
        headers=headers,
        json={
            "provider": "openai",
            "model": "custom-fine-tuned",
            "input_cost_per_1m_usd": 1.0,
            "output_cost_per_1m_usd": 2.0,
            "cached_input_cost_per_1m_usd": 0.5,
        },
    )
    assert put_resp.status_code == 200

    res = await calculate_cost_usd(
        db_session,
        provider="openai",
        model="custom-fine-tuned",
        input_tokens=1_000_000,
        output_tokens=500_000,
        cached_tokens=500_000,
    )
    # 500k uncached * $1 + 500k cached * $0.5 + 500k out * $2 = $0.5 + $0.25 + $1.0 = $1.75
    assert res.pricing_available is True
    assert res.cost_usd == pytest.approx(1.75)

    # Missing usage returns pricing_available=False (never invents token usage)
    missing = await calculate_cost_usd(
        db_session,
        provider="openai",
        model="gpt-4o",
        input_tokens=None,
        output_tokens=None,
    )
    assert missing.pricing_available is False
    assert missing.cost_usd is None


@pytest.mark.asyncio
async def test_analytics_overview_and_retention(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "analytics@example.com",
            "password": "StrongPass123!",
            "full_name": "Analytics User",
            "organization_name": "Analytics Org",
        },
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
    orgs = (await client.get("/api/v1/organizations", headers=headers)).json()
    proj = (
        await client.post(
            "/api/v1/projects",
            headers=headers,
            json={
                "organization_id": orgs[0]["id"],
                "name": "Analytics App",
                "retention_days": 7,
            },
        )
    ).json()
    key = (
        await client.post(
            f"/api/v1/projects/{proj['id']}/api-keys",
            headers=headers,
            json={"name": "an-key"},
        )
    ).json()["raw_key"]

    # Empty state returns zero metrics without hardcoded numbers
    empty_resp = await client.get(
        f"/api/v1/projects/{proj['id']}/analytics",
        headers=headers,
    )
    assert empty_resp.status_code == 200
    assert empty_resp.json()["total_requests"] == 0
    assert empty_resp.json()["avg_latency_ms"] is None

    # Ingest two traces (one ok, one error)
    await client.post(
        "/v1/spans",
        headers={"X-AgentXray-Key": key},
        json={
            "trace_id": "an-trace-1",
            "name": "fast-query",
            "provider": "openai",
            "model": "gpt-4o-mini",
            "status": "ok",
            "duration_ms": 120.0,
            "input_tokens": 500,
            "output_tokens": 200,
            "finalize_trace": True,
        },
    )
    await client.post(
        "/v1/spans",
        headers={"X-AgentXray-Key": key},
        json={
            "trace_id": "an-trace-2",
            "name": "slow-error",
            "provider": "anthropic",
            "model": "claude-3-5-sonnet-20241022",
            "status": "error",
            "duration_ms": 1500.0,
            "error_message": "Upstream timeout",
            "finalize_trace": True,
        },
    )

    summary = (await client.get("/api/v1/analytics/overview", headers=headers)).json()
    assert summary["total_requests"] == 2
    assert summary["successful_requests"] == 1
    assert summary["failed_requests"] == 1
    assert summary["error_rate"] == 50.0
    assert summary["p95_latency_ms"] == 1500.0
    assert summary["cost_unavailable_count"] == 1

    # Retention purge removes expired trace
    old_trace = Trace(
        id="expired-trace-1",
        organization_id=orgs[0]["id"],
        project_id=proj["id"],
        name="expired",
        status="ok",
        started_at=datetime.now(UTC) - timedelta(days=30),
    )
    db_session.add(old_trace)
    await db_session.commit()

    purged = await purge_expired_traces(db_session)
    assert purged == 1


@pytest.mark.asyncio
async def test_gpu_metrics_and_simulator_endpoint(client: AsyncClient) -> None:
    sim = get_gpu_metrics(force_simulator=True)
    assert sim.is_simulated is True
    assert sim.source == "simulator"
    assert len(sim.devices) == 1
    assert sim.devices[0].memory_total_mb > 0

    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "gpu@example.com",
            "password": "StrongPass123!",
            "full_name": "GPU Tester",
            "organization_name": "GPU Org",
        },
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
    resp = await client.get("/api/v1/gpu/metrics?simulate=true", headers=headers)
    assert resp.status_code == 200
    body = resp.json()
    assert body["is_simulated"] is True
    assert len(body["devices"]) == 1
