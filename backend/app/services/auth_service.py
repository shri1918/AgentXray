import re
import secrets
from datetime import timedelta

import jwt
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import (
    create_jwt_token,
    decode_jwt_token,
    hash_password,
    verify_password,
)
from app.models.auth import Organization, OrganizationMember, User
from app.schemas.auth import (
    AuthTokenResponse,
    ChangePasswordRequest,
    UpdateProfileRequest,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
)
from app.services.audit_service import record_audit_log


def slugify_name(value: str) -> str:
    """Convert a display name into a URL-safe lowercase slug."""
    cleaned = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return cleaned or "workspace"


async def _unique_org_slug(db: AsyncSession, base_name: str) -> str:
    base = slugify_name(base_name)[:100]
    candidate = base
    for _ in range(5):
        existing = await db.scalar(
            select(Organization.id).where(Organization.slug == candidate)
        )
        if existing is None:
            return candidate
        candidate = f"{base}-{secrets.token_hex(3)}"
    return f"{base}-{secrets.token_hex(5)}"


def _issue_tokens_for_user(user: User) -> AuthTokenResponse:
    settings = get_settings()
    access_delta = timedelta(minutes=settings.access_token_expire_minutes)
    refresh_delta = timedelta(days=settings.refresh_token_expire_days)
    access_token = create_jwt_token(
        subject=user.id,
        token_type="access",
        expires_delta=access_delta,
        extra_claims={"email": user.email},
    )
    refresh_token = create_jwt_token(
        subject=user.id,
        token_type="refresh",
        expires_delta=refresh_delta,
    )
    return AuthTokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in_seconds=int(access_delta.total_seconds()),
        user=UserResponse.model_validate(user),
    )


async def register_user(
    db: AsyncSession,
    payload: UserRegisterRequest,
) -> AuthTokenResponse:
    """Register a new user and provision their initial organization."""
    normalized_email = payload.email.lower().strip()
    existing = await db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        email=normalized_email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        is_active=True,
    )
    db.add(user)
    await db.flush()

    org_name = (
        payload.organization_name.strip()
        if payload.organization_name
        else f"{user.full_name}'s Organization"
    )
    org = Organization(
        name=org_name,
        slug=await _unique_org_slug(db, org_name),
    )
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
        action="user.registered",
        actor_user_id=user.id,
        organization_id=org.id,
        details={"email": user.email},
    )
    await db.commit()
    await db.refresh(user)
    return _issue_tokens_for_user(user)


async def login_user(
    db: AsyncSession,
    payload: UserLoginRequest,
) -> AuthTokenResponse:
    """Authenticate an existing user and issue access and refresh tokens."""
    normalized_email = payload.email.lower().strip()
    user = await db.scalar(select(User).where(User.email == normalized_email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is disabled.",
        )
    return _issue_tokens_for_user(user)


async def refresh_user_tokens(
    db: AsyncSession,
    refresh_token: str,
) -> AuthTokenResponse:
    """Validate a refresh JWT and issue rotated access and refresh tokens."""
    try:
        claims = decode_jwt_token(refresh_token)
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token.",
        ) from exc

    if claims.get("type") != "refresh" or not claims.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token type.",
        )

    user = await db.scalar(select(User).where(User.id == claims["sub"]))
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or inactive.",
        )
    return _issue_tokens_for_user(user)


async def update_user_profile(
    db: AsyncSession,
    user: User,
    payload: UpdateProfileRequest,
) -> User:
    """Update authenticated user profile fields."""
    user.full_name = payload.full_name.strip()
    await record_audit_log(
        db,
        action="user.profile_updated",
        actor_user_id=user.id,
    )
    await db.commit()
    await db.refresh(user)
    return user


async def change_user_password(
    db: AsyncSession,
    user: User,
    payload: ChangePasswordRequest,
) -> None:
    """Verify current password and update to a new Argon2id hash."""
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    user.password_hash = hash_password(payload.new_password)
    await record_audit_log(
        db,
        action="user.password_changed",
        actor_user_id=user.id,
    )
    await db.commit()
