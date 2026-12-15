from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class ProjectCreateRequest(BaseModel):
    organization_id: str
    name: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    capture_prompts: bool = True
    redact_sensitive: bool = True
    retention_days: int = Field(default=30, ge=1, le=3650)


class ProjectUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    capture_prompts: bool | None = None
    redact_sensitive: bool | None = None
    retention_days: int | None = Field(default=None, ge=1, le=3650)


class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    organization_id: str
    name: str
    slug: str
    description: str | None
    capture_prompts: bool
    redact_sensitive: bool
    retention_days: int
    created_at: datetime
    updated_at: datetime


class ApiKeyCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class ApiKeyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    project_id: str
    name: str
    key_prefix: str
    last_used_at: datetime | None
    revoked_at: datetime | None
    created_at: datetime


class ApiKeyCreatedResponse(ApiKeyResponse):
    """Returned once upon key creation with the raw ax_live_* secret."""

    raw_key: str


class ProviderConfigUpsertRequest(BaseModel):
    provider: str = Field(min_length=2, max_length=64)
    base_url: str = Field(min_length=4, max_length=512)
    is_enabled: bool = True


class ProviderConfigResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    project_id: str
    provider: str
    base_url: str
    is_enabled: bool
    created_at: datetime
    updated_at: datetime


class AuditLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    organization_id: str | None
    project_id: str | None
    actor_user_id: str | None
    action: str
    details_json: dict[str, Any] | None
    created_at: datetime
