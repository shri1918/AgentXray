from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.project import AuditLog


async def record_audit_log(
    db: AsyncSession,
    *,
    action: str,
    actor_user_id: str | None = None,
    organization_id: str | None = None,
    project_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    """Persist an administrative audit log entry."""
    entry = AuditLog(
        action=action,
        actor_user_id=actor_user_id,
        organization_id=organization_id,
        project_id=project_id,
        details_json=details,
    )
    db.add(entry)
    await db.flush()
    return entry
