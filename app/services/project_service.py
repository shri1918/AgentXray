import secrets
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import API_KEY_PREFIX, generate_api_key, hash_api_key
from app.models.auth import OrganizationMember, User
from app.models.project import AuditLog, Project, ProjectApiKey, ProviderConfig
from app.schemas.project import (
    ApiKeyCreatedResponse,
    ApiKeyCreateRequest,
    ProjectCreateRequest,
    ProjectUpdateRequest,
    ProviderConfigUpsertRequest,
)
from app.services.audit_service import record_audit_log
from app.services.auth_service import slugify_name
from app.services.org_service import require_org_membership

DEFAULT_PROVIDER_ENDPOINTS: dict[str, str] = {
    "openai": "https://api.openai.com/v1",
    "anthropic": "https://api.anthropic.com",
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai",
    "ollama": "http://localhost:11434/v1",
    "vllm": "http://localhost:8001/v1",
}


async def _unique_project_slug(
    db: AsyncSession,
    organization_id: str,
    name: str,
) -> str:
    base = slugify_name(name)[:100]
    candidate = base
    while await db.scalar(
        select(Project.id).where(
            Project.organization_id == organization_id,
            Project.slug == candidate,
        )
    ):
        candidate = f"{base}-{secrets.token_hex(3)}"
    return candidate


async def require_project_access(
    db: AsyncSession,
    project_id: str,
    user_id: str,
    min_role: str = "viewer",
) -> Project:
    """Fetch project and enforce organization membership + RBAC isolation."""
    project = await db.scalar(select(Project).where(Project.id == project_id))
    if project is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Project not found.",
        )
    await require_org_membership(
        db,
        organization_id=project.organization_id,
        user_id=user_id,
        min_role=min_role,
    )
    return project


async def list_projects_for_user(
    db: AsyncSession,
    user_id: str,
    organization_id: str | None = None,
) -> list[Project]:
    """List projects across the user's organizations (or a specific organization)."""
    stmt = (
        select(Project)
        .join(
            OrganizationMember,
            OrganizationMember.organization_id == Project.organization_id,
        )
        .where(OrganizationMember.user_id == user_id)
    )
    if organization_id is not None:
        stmt = stmt.where(Project.organization_id == organization_id)
    stmt = stmt.order_by(Project.created_at.desc())
    return list((await db.scalars(stmt)).all())


async def create_project(
    db: AsyncSession,
    user: User,
    payload: ProjectCreateRequest,
) -> Project:
    """Create a new project within an organization and seed default provider endpoints."""
    await require_org_membership(
        db,
        organization_id=payload.organization_id,
        user_id=user.id,
        min_role="member",
    )
    project = Project(
        organization_id=payload.organization_id,
        name=payload.name.strip(),
        slug=await _unique_project_slug(db, payload.organization_id, payload.name),
        description=payload.description,
        capture_prompts=payload.capture_prompts,
        redact_sensitive=payload.redact_sensitive,
        retention_days=payload.retention_days,
    )
    db.add(project)
    await db.flush()

    for provider_name, default_url in DEFAULT_PROVIDER_ENDPOINTS.items():
        db.add(
            ProviderConfig(
                project_id=project.id,
                provider=provider_name,
                base_url=default_url,
                is_enabled=True,
            )
        )

    await record_audit_log(
        db,
        action="project.created",
        actor_user_id=user.id,
        organization_id=project.organization_id,
        project_id=project.id,
        details={"name": project.name, "slug": project.slug},
    )
    await db.commit()
    await db.refresh(project)
    return project


async def update_project(
    db: AsyncSession,
    project_id: str,
    user: User,
    payload: ProjectUpdateRequest,
) -> Project:
    """Update project configuration fields."""
    project = await require_project_access(db, project_id, user.id, min_role="member")
    if payload.name is not None:
        project.name = payload.name.strip()
    if payload.description is not None:
        project.description = payload.description
    if payload.capture_prompts is not None:
        project.capture_prompts = payload.capture_prompts
    if payload.redact_sensitive is not None:
        project.redact_sensitive = payload.redact_sensitive
    if payload.retention_days is not None:
        project.retention_days = payload.retention_days

    await record_audit_log(
        db,
        action="project.updated",
        actor_user_id=user.id,
        organization_id=project.organization_id,
        project_id=project.id,
    )
    await db.commit()
    await db.refresh(project)
    return project


async def delete_project(
    db: AsyncSession,
    project_id: str,
    user: User,
) -> None:
    """Delete a project (requires admin or owner role)."""
    project = await require_project_access(db, project_id, user.id, min_role="admin")
    await record_audit_log(
        db,
        action="project.deleted",
        actor_user_id=user.id,
        organization_id=project.organization_id,
        project_id=project.id,
        details={"name": project.name},
    )
    await db.delete(project)
    await db.commit()


async def list_project_api_keys(
    db: AsyncSession,
    project_id: str,
    user: User,
) -> list[ProjectApiKey]:
    """List masked API key records for a project."""
    await require_project_access(db, project_id, user.id, min_role="viewer")
    rows = await db.scalars(
        select(ProjectApiKey)
        .where(ProjectApiKey.project_id == project_id)
        .order_by(ProjectApiKey.created_at.desc())
    )
    return list(rows.all())


async def create_project_api_key(
    db: AsyncSession,
    project_id: str,
    user: User,
    payload: ApiKeyCreateRequest,
) -> ApiKeyCreatedResponse:
    """Generate a hashed project API key and return the raw secret once."""
    project = await require_project_access(db, project_id, user.id, min_role="member")
    raw_key, key_prefix, key_hash = generate_api_key()
    key_record = ProjectApiKey(
        project_id=project.id,
        name=payload.name.strip(),
        key_prefix=key_prefix,
        key_hash=key_hash,
    )
    db.add(key_record)
    await db.flush()
    await record_audit_log(
        db,
        action="project.api_key_created",
        actor_user_id=user.id,
        organization_id=project.organization_id,
        project_id=project.id,
        details={"key_id": key_record.id, "key_prefix": key_prefix},
    )
    await db.commit()
    await db.refresh(key_record)
    return ApiKeyCreatedResponse(
        id=key_record.id,
        project_id=key_record.project_id,
        name=key_record.name,
        key_prefix=key_record.key_prefix,
        last_used_at=key_record.last_used_at,
        revoked_at=key_record.revoked_at,
        created_at=key_record.created_at,
        raw_key=raw_key,
    )


async def revoke_project_api_key(
    db: AsyncSession,
    project_id: str,
    key_id: str,
    user: User,
) -> ProjectApiKey:
    """Revoke an active project API key."""
    project = await require_project_access(db, project_id, user.id, min_role="member")
    key_record = await db.scalar(
        select(ProjectApiKey).where(
            ProjectApiKey.id == key_id,
            ProjectApiKey.project_id == project.id,
        )
    )
    if key_record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="API key not found.",
        )
    if key_record.revoked_at is None:
        key_record.revoked_at = datetime.now(UTC)
        await record_audit_log(
            db,
            action="project.api_key_revoked",
            actor_user_id=user.id,
            organization_id=project.organization_id,
            project_id=project.id,
            details={"key_id": key_record.id, "key_prefix": key_record.key_prefix},
        )
        await db.commit()
        await db.refresh(key_record)
    return key_record


async def resolve_project_by_api_key(
    db: AsyncSession,
    raw_key: str,
) -> Project:
    """Authenticate an ax_live_* API key and return its owning Project."""
    if not raw_key.startswith(API_KEY_PREFIX):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid AgentXray project API key format.",
        )
    key_hash = hash_api_key(raw_key)
    row = (
        await db.execute(
            select(ProjectApiKey, Project)
            .join(Project, Project.id == ProjectApiKey.project_id)
            .where(ProjectApiKey.key_hash == key_hash)
        )
    ).first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid project API key.",
        )
    key_record, project = row
    if key_record.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Project API key has been revoked.",
        )
    key_record.last_used_at = datetime.now(UTC)
    await db.commit()
    return project


async def list_provider_configs(
    db: AsyncSession,
    project_id: str,
    user: User,
) -> list[ProviderConfig]:
    """List upstream provider configurations for a project."""
    await require_project_access(db, project_id, user.id, min_role="viewer")
    rows = await db.scalars(
        select(ProviderConfig)
        .where(ProviderConfig.project_id == project_id)
        .order_by(ProviderConfig.provider.asc())
    )
    return list(rows.all())


async def upsert_provider_config(
    db: AsyncSession,
    project_id: str,
    user: User,
    payload: ProviderConfigUpsertRequest,
) -> ProviderConfig:
    """Create or update upstream endpoint configuration for a provider."""
    project = await require_project_access(db, project_id, user.id, min_role="member")
    provider_name = payload.provider.lower().strip()
    existing = await db.scalar(
        select(ProviderConfig).where(
            ProviderConfig.project_id == project.id,
            ProviderConfig.provider == provider_name,
        )
    )
    if existing is None:
        existing = ProviderConfig(
            project_id=project.id,
            provider=provider_name,
            base_url=payload.base_url.strip().rstrip("/"),
            is_enabled=payload.is_enabled,
        )
        db.add(existing)
    else:
        existing.base_url = payload.base_url.strip().rstrip("/")
        existing.is_enabled = payload.is_enabled

    await record_audit_log(
        db,
        action="project.provider_config_updated",
        actor_user_id=user.id,
        organization_id=project.organization_id,
        project_id=project.id,
        details={"provider": provider_name, "is_enabled": payload.is_enabled},
    )
    await db.commit()
    await db.refresh(existing)
    return existing


async def list_project_audit_logs(
    db: AsyncSession,
    project_id: str,
    user: User,
    limit: int = 50,
) -> list[AuditLog]:
    """Return recent audit logs for a project."""
    await require_project_access(db, project_id, user.id, min_role="viewer")
    rows = await db.scalars(
        select(AuditLog)
        .where(AuditLog.project_id == project_id)
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
    )
    return list(rows.all())
