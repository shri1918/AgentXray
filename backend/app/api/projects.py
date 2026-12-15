from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.auth import User
from app.schemas.project import (
    ApiKeyCreatedResponse,
    ApiKeyCreateRequest,
    ApiKeyResponse,
    AuditLogResponse,
    ProjectCreateRequest,
    ProjectResponse,
    ProjectUpdateRequest,
    ProviderConfigResponse,
    ProviderConfigUpsertRequest,
)
from app.services.project_service import (
    create_project,
    create_project_api_key,
    delete_project,
    list_project_api_keys,
    list_project_audit_logs,
    list_projects_for_user,
    list_provider_configs,
    require_project_access,
    revoke_project_api_key,
    update_project,
    upsert_provider_config,
)

router = APIRouter(prefix="/api/v1/projects", tags=["projects"])


@router.get("", response_model=list[ProjectResponse])
async def list_projects(
    organization_id: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ProjectResponse]:
    """List projects accessible to the authenticated user."""
    projects = await list_projects_for_user(db, current_user.id, organization_id)
    return [ProjectResponse.model_validate(item) for item in projects]


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
async def create_new_project(
    payload: ProjectCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProjectResponse:
    """Create a project inside an organization."""
    project = await create_project(db, current_user, payload)
    return ProjectResponse.model_validate(project)


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProjectResponse:
    """Fetch a single project after checking organization isolation."""
    project = await require_project_access(db, project_id, current_user.id)
    return ProjectResponse.model_validate(project)


@router.patch("/{project_id}", response_model=ProjectResponse)
async def patch_project(
    project_id: str,
    payload: ProjectUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProjectResponse:
    """Update project settings."""
    project = await update_project(db, project_id, current_user, payload)
    return ProjectResponse.model_validate(project)


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_project(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete a project (admin/owner only)."""
    await delete_project(db, project_id, current_user)


@router.get("/{project_id}/api-keys", response_model=list[ApiKeyResponse])
async def get_api_keys(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ApiKeyResponse]:
    """List masked API keys for a project."""
    keys = await list_project_api_keys(db, project_id, current_user)
    return [ApiKeyResponse.model_validate(item) for item in keys]


@router.post(
    "/{project_id}/api-keys",
    response_model=ApiKeyCreatedResponse,
    status_code=status.HTTP_201_CREATED,
)
async def generate_key(
    project_id: str,
    payload: ApiKeyCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiKeyCreatedResponse:
    """Create a project API key; raw secret is returned once."""
    return await create_project_api_key(db, project_id, current_user, payload)


@router.delete("/{project_id}/api-keys/{key_id}", response_model=ApiKeyResponse)
async def revoke_key(
    project_id: str,
    key_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApiKeyResponse:
    """Revoke an active project API key."""
    key_record = await revoke_project_api_key(db, project_id, key_id, current_user)
    return ApiKeyResponse.model_validate(key_record)


@router.get("/{project_id}/providers", response_model=list[ProviderConfigResponse])
async def get_providers(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ProviderConfigResponse]:
    """List upstream provider endpoints configured for a project."""
    configs = await list_provider_configs(db, project_id, current_user)
    return [ProviderConfigResponse.model_validate(item) for item in configs]


@router.put("/{project_id}/providers", response_model=ProviderConfigResponse)
async def put_provider(
    project_id: str,
    payload: ProviderConfigUpsertRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ProviderConfigResponse:
    """Upsert an upstream provider endpoint configuration."""
    cfg = await upsert_provider_config(db, project_id, current_user, payload)
    return ProviderConfigResponse.model_validate(cfg)


@router.get("/{project_id}/audit-logs", response_model=list[AuditLogResponse])
async def get_audit_logs(
    project_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[AuditLogResponse]:
    """List recent audit events for a project."""
    logs = await list_project_audit_logs(db, project_id, current_user)
    return [AuditLogResponse.model_validate(item) for item in logs]
