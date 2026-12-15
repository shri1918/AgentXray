from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.project import Project
from app.models.telemetry import Trace


async def purge_expired_traces(db: AsyncSession) -> int:
    """Delete traces older than each project's configured retention_days."""
    projects = list((await db.scalars(select(Project))).all())
    deleted_total = 0
    now = datetime.now(UTC)

    for project in projects:
        cutoff = now - timedelta(days=max(1, project.retention_days))
        result = await db.execute(
            delete(Trace).where(
                Trace.project_id == project.id,
                Trace.started_at < cutoff,
            )
        )
        deleted_total += int(result.rowcount or 0)

    await db.commit()
    return deleted_total
