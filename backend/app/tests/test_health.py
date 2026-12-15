from datetime import timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import inspect

from app.core.database import check_database_health
from app.core.security import (
    create_jwt_token,
    decode_jwt_token,
    generate_api_key,
    hash_api_key,
    hash_password,
    verify_password,
)


@pytest.mark.asyncio
async def test_liveness_endpoint(client: AsyncClient) -> None:
    response = await client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["service"] == "AgentXray"
    assert "X-Request-ID" in response.headers


@pytest.mark.asyncio
async def test_readiness_endpoint_healthy(client: AsyncClient) -> None:
    response = await client.get("/api/v1/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert payload["database_connected"] is True
    assert payload["storage_backend"] in {"sqlite", "postgresql"}


@pytest.mark.asyncio
async def test_readiness_endpoint_degraded(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def _failing_db_check() -> bool:
        return False

    monkeypatch.setattr("app.api.health.check_database_health", _failing_db_check)
    response = await client.get("/api/v1/health")
    assert response.status_code == 503
    payload = response.json()
    assert payload["status"] == "degraded"
    assert payload["database_connected"] is False


@pytest.mark.asyncio
async def test_database_schema_tables_created(test_engine) -> None:
    assert await check_database_health(test_engine) is True
    async with test_engine.connect() as conn:
        table_names = await conn.run_sync(
            lambda sync_conn: set(inspect(sync_conn).get_table_names())
        )
    expected = {
        "users",
        "organizations",
        "organization_members",
        "projects",
        "project_api_keys",
        "provider_configs",
        "audit_logs",
        "traces",
        "spans",
        "events",
        "model_pricing",
    }
    assert expected.issubset(table_names)


def test_security_primitives_roundtrip() -> None:
    pw_hash = hash_password("super-secret-passphrase")
    assert pw_hash != "super-secret-passphrase"
    assert verify_password("super-secret-passphrase", pw_hash) is True
    assert verify_password("wrong-passphrase", pw_hash) is False

    raw_key, key_prefix, key_hash = generate_api_key()
    assert raw_key.startswith("ax_live_")
    assert raw_key.startswith(key_prefix)
    assert hash_api_key(raw_key) == key_hash

    token = create_jwt_token(
        subject="user-123",
        token_type="access",
        expires_delta=timedelta(minutes=15),
    )
    claims = decode_jwt_token(token)
    assert claims["sub"] == "user-123"
    assert claims["type"] == "access"
