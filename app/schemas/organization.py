from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

OrgRole = Literal["owner", "admin", "member", "viewer"]


class OrganizationCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)


class OrganizationMemberAddRequest(BaseModel):
    email: EmailStr
    role: OrgRole = "member"


class OrganizationMemberUpdateRequest(BaseModel):
    role: OrgRole


class OrganizationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    slug: str
    role: str | None = None
    created_at: datetime


class OrganizationMemberResponse(BaseModel):
    id: str
    organization_id: str
    user_id: str
    email: EmailStr
    full_name: str
    role: str
    created_at: datetime
