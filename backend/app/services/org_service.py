import secrets

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.auth import Organization, OrganizationMember, User
from app.schemas.organization import (
    OrganizationCreateRequest,
    OrganizationMemberAddRequest,
    OrganizationMemberResponse,
    OrganizationMemberUpdateRequest,
    OrganizationResponse,
)
from app.services.audit_service import record_audit_log
from app.services.auth_service import slugify_name

ROLE_RANK: dict[str, int] = {
    "viewer": 1,
    "member": 2,
    "admin": 3,
    "owner": 4,
}


def has_min_role(role: str, min_role: str) -> bool:
    """Return True if role meets or exceeds min_role privilege level."""
    return ROLE_RANK.get(role, 0) >= ROLE_RANK.get(min_role, 99)


async def require_org_membership(
    db: AsyncSession,
    organization_id: str,
    user_id: str,
    min_role: str = "viewer",
) -> OrganizationMember:
    """Verify user belongs to organization_id with at least min_role."""
    membership = await db.scalar(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == user_id,
        )
    )
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Organization not found.",
        )
    if not has_min_role(membership.role, min_role):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient organization permissions.",
        )
    return membership


async def list_user_organizations(
    db: AsyncSession,
    user_id: str,
) -> list[OrganizationResponse]:
    """List all organizations the user belongs to along with their role."""
    rows = (
        await db.execute(
            select(Organization, OrganizationMember.role)
            .join(
                OrganizationMember,
                OrganizationMember.organization_id == Organization.id,
            )
            .where(OrganizationMember.user_id == user_id)
            .order_by(Organization.created_at.asc())
        )
    ).all()
    return [
        OrganizationResponse(
            id=org.id,
            name=org.name,
            slug=org.slug,
            role=role,
            created_at=org.created_at,
        )
        for org, role in rows
    ]


async def create_organization(
    db: AsyncSession,
    user: User,
    payload: OrganizationCreateRequest,
) -> OrganizationResponse:
    """Create a new organization and assign the creator as owner."""
    base_slug = slugify_name(payload.name)[:100]
    slug = base_slug
    while await db.scalar(select(Organization.id).where(Organization.slug == slug)):
        slug = f"{base_slug}-{secrets.token_hex(3)}"

    org = Organization(name=payload.name.strip(), slug=slug)
    db.add(org)
    await db.flush()

    membership = OrganizationMember(
        organization_id=org.id,
        user_id=user.id,
        role="owner",
    )
    db.add(membership)
    await record_audit_log(
        db,
        action="organization.created",
        actor_user_id=user.id,
        organization_id=org.id,
        details={"name": org.name, "slug": org.slug},
    )
    await db.commit()
    await db.refresh(org)
    return OrganizationResponse(
        id=org.id,
        name=org.name,
        slug=org.slug,
        role="owner",
        created_at=org.created_at,
    )


async def list_organization_members(
    db: AsyncSession,
    organization_id: str,
    actor_user_id: str,
) -> list[OrganizationMemberResponse]:
    """List members of an organization after checking membership."""
    await require_org_membership(db, organization_id, actor_user_id, min_role="viewer")
    rows = (
        await db.execute(
            select(OrganizationMember, User)
            .join(User, User.id == OrganizationMember.user_id)
            .where(OrganizationMember.organization_id == organization_id)
            .order_by(OrganizationMember.created_at.asc())
        )
    ).all()
    return [
        OrganizationMemberResponse(
            id=member.id,
            organization_id=member.organization_id,
            user_id=member.user_id,
            email=user.email,
            full_name=user.full_name,
            role=member.role,
            created_at=member.created_at,
        )
        for member, user in rows
    ]


async def add_organization_member(
    db: AsyncSession,
    organization_id: str,
    actor_user: User,
    payload: OrganizationMemberAddRequest,
) -> OrganizationMemberResponse:
    """Add an existing user to an organization (requires admin or owner)."""
    await require_org_membership(db, organization_id, actor_user.id, min_role="admin")
    target_user = await db.scalar(
        select(User).where(User.email == payload.email.lower().strip())
    )
    if target_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Target user not found.",
        )
    existing = await db.scalar(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == target_user.id,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="User is already a member of this organization.",
        )

    member = OrganizationMember(
        organization_id=organization_id,
        user_id=target_user.id,
        role=payload.role,
    )
    db.add(member)
    await record_audit_log(
        db,
        action="organization.member_added",
        actor_user_id=actor_user.id,
        organization_id=organization_id,
        details={"target_user_id": target_user.id, "role": payload.role},
    )
    await db.commit()
    await db.refresh(member)
    return OrganizationMemberResponse(
        id=member.id,
        organization_id=member.organization_id,
        user_id=member.user_id,
        email=target_user.email,
        full_name=target_user.full_name,
        role=member.role,
        created_at=member.created_at,
    )


async def update_organization_member(
    db: AsyncSession,
    organization_id: str,
    member_id: str,
    actor_user: User,
    payload: OrganizationMemberUpdateRequest,
) -> OrganizationMemberResponse:
    """Update a member's role within an organization (requires owner)."""
    await require_org_membership(db, organization_id, actor_user.id, min_role="owner")
    row = (
        await db.execute(
            select(OrganizationMember, User)
            .join(User, User.id == OrganizationMember.user_id)
            .where(
                OrganizationMember.id == member_id,
                OrganizationMember.organization_id == organization_id,
            )
        )
    ).first()
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Member not found.",
        )
    member, user = row
    member.role = payload.role
    await record_audit_log(
        db,
        action="organization.member_role_updated",
        actor_user_id=actor_user.id,
        organization_id=organization_id,
        details={"target_user_id": user.id, "role": payload.role},
    )
    await db.commit()
    await db.refresh(member)
    return OrganizationMemberResponse(
        id=member.id,
        organization_id=member.organization_id,
        user_id=member.user_id,
        email=user.email,
        full_name=user.full_name,
        role=member.role,
        created_at=member.created_at,
    )
