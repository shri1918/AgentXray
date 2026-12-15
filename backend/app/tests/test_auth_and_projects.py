import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.project_service import resolve_project_by_api_key


async def _register(
    client: AsyncClient,
    email: str,
    password: str = "StrongPass123!",
    full_name: str = "Ada Lovelace",
    organization_name: str | None = "Analytical Engines",
) -> dict:
    resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": password,
            "full_name": full_name,
            "organization_name": organization_name,
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


@pytest.mark.asyncio
async def test_auth_lifecycle(client: AsyncClient) -> None:
    reg = await _register(client, "ada@example.com")
    access_token = reg["access_token"]
    refresh_token = reg["refresh_token"]

    # Duplicate email returns 409
    dup = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "ada@example.com",
            "password": "StrongPass123!",
            "full_name": "Ada Two",
        },
    )
    assert dup.status_code == 409

    # Login
    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "ada@example.com", "password": "StrongPass123!"},
    )
    assert login.status_code == 200
    assert login.json()["user"]["email"] == "ada@example.com"

    # Refresh token
    ref = await client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": refresh_token},
    )
    assert ref.status_code == 200
    assert ref.json()["access_token"] != ""

    # Profile & password change
    headers = {"Authorization": f"Bearer {access_token}"}
    me = await client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["full_name"] == "Ada Lovelace"

    patch_me = await client.patch(
        "/api/v1/auth/me",
        headers=headers,
        json={"full_name": "Augusta Ada"},
    )
    assert patch_me.status_code == 200
    assert patch_me.json()["full_name"] == "Augusta Ada"

    pw_change = await client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={
            "current_password": "StrongPass123!",
            "new_password": "EvenStronger456!",
        },
    )
    assert pw_change.status_code == 200

    old_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "ada@example.com", "password": "StrongPass123!"},
    )
    assert old_login.status_code == 401


@pytest.mark.asyncio
async def test_organization_and_project_isolation(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    user_a = await _register(client, "alice@example.com", full_name="Alice")
    user_b = await _register(client, "bob@example.com", full_name="Bob")

    headers_a = {"Authorization": f"Bearer {user_a['access_token']}"}
    headers_b = {"Authorization": f"Bearer {user_b['access_token']}"}

    orgs_a = (await client.get("/api/v1/organizations", headers=headers_a)).json()
    assert len(orgs_a) == 1
    org_a_id = orgs_a[0]["id"]

    # Alice creates a project
    proj_resp = await client.post(
        "/api/v1/projects",
        headers=headers_a,
        json={"organization_id": org_a_id, "name": "RAG Support Agent"},
    )
    assert proj_resp.status_code == 201
    project_id = proj_resp.json()["id"]

    # Bob cannot access Alice's org or project
    assert (
        await client.get(f"/api/v1/projects/{project_id}", headers=headers_b)
    ).status_code == 404
    assert (
        await client.get(f"/api/v1/organizations/{org_a_id}/members", headers=headers_b)
    ).status_code == 404

    # Alice invites Bob as viewer; Bob can read project but cannot edit or generate keys
    add_resp = await client.post(
        f"/api/v1/organizations/{org_a_id}/members",
        headers=headers_a,
        json={"email": "bob@example.com", "role": "viewer"},
    )
    assert add_resp.status_code == 201

    assert (
        await client.get(f"/api/v1/projects/{project_id}", headers=headers_b)
    ).status_code == 200
    assert (
        await client.patch(
            f"/api/v1/projects/{project_id}",
            headers=headers_b,
            json={"name": "Hijacked"},
        )
    ).status_code == 403

    # Alice creates an API key, verifies raw_key is returned once and masked in list
    key_resp = await client.post(
        f"/api/v1/projects/{project_id}/api-keys",
        headers=headers_a,
        json={"name": "local-dev-key"},
    )
    assert key_resp.status_code == 201
    key_payload = key_resp.json()
    raw_key = key_payload["raw_key"]
    assert raw_key.startswith("ax_live_")

    keys_list = (
        await client.get(f"/api/v1/projects/{project_id}/api-keys", headers=headers_a)
    ).json()
    assert len(keys_list) == 1
    assert "raw_key" not in keys_list[0]

    # Project API key cannot be used to call user endpoints
    assert (
        await client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {raw_key}"},
        )
    ).status_code == 401

    # API key resolves to the right project, then fails after revocation
    resolved = await resolve_project_by_api_key(db_session, raw_key)
    assert resolved.id == project_id

    revoke_resp = await client.delete(
        f"/api/v1/projects/{project_id}/api-keys/{key_payload['id']}",
        headers=headers_a,
    )
    assert revoke_resp.status_code == 200
    assert revoke_resp.json()["revoked_at"] is not None

    with pytest.raises(Exception):
        await resolve_project_by_api_key(db_session, raw_key)

    # Audit logs recorded
    audits = (
        await client.get(f"/api/v1/projects/{project_id}/audit-logs", headers=headers_a)
    ).json()
    actions = {entry["action"] for entry in audits}
    assert "project.created" in actions
    assert "project.api_key_created" in actions
    assert "project.api_key_revoked" in actions
