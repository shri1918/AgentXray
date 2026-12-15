from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin

if TYPE_CHECKING:
    from app.models.auth import Organization
    from app.models.telemetry import Trace


class Project(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Isolated AI observability project scoped to an organization."""

    __tablename__ = "projects"
    __table_args__ = (
        UniqueConstraint("organization_id", "slug", name="uq_project_org_slug"),
    )

    organization_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    capture_prompts: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    redact_sensitive: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    retention_days: Mapped[int] = mapped_column(Integer, default=30, nullable=False)

    organization: Mapped["Organization"] = relationship(back_populates="projects")
    api_keys: Mapped[list["ProjectApiKey"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
    )
    provider_configs: Mapped[list["ProviderConfig"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
    )
    traces: Mapped[list["Trace"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
    )


class ProjectApiKey(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Hashed project API key used by applications and the AgentXray SDK."""

    __tablename__ = "project_api_keys"

    project_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("projects.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    key_prefix: Mapped[str] = mapped_column(String(24), nullable=False)
    key_hash: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    project: Mapped[Project] = relationship(back_populates="api_keys")


class ProviderConfig(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Upstream LLM provider endpoint configuration for a project."""

    __tablename__ = "provider_configs"
    __table_args__ = (
        UniqueConstraint("project_id", "provider", name="uq_provider_config_project"),
    )

    project_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("projects.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    provider: Mapped[str] = mapped_column(String(64), nullable=False)
    base_url: Mapped[str] = mapped_column(String(512), nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    extra_headers_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)

    project: Mapped[Project] = relationship(back_populates="provider_configs")


class AuditLog(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """Audit trail for administrative operations across organizations and projects."""

    __tablename__ = "audit_logs"

    organization_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("organizations.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    project_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("projects.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    actor_user_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    action: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    details_json: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
