from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.auth import User
from app.schemas.auth import (
    AuthTokenResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    MessageResponse,
    TokenRefreshRequest,
    UpdateProfileRequest,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
)
from app.services.auth_service import (
    change_user_password,
    login_user,
    refresh_user_tokens,
    register_user,
    update_user_profile,
)

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.post(
    "/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
)
async def register(
    payload: UserRegisterRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthTokenResponse:
    """Register a new user and create their default organization."""
    return await register_user(db, payload)


@router.post("/login", response_model=AuthTokenResponse)
async def login(
    payload: UserLoginRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthTokenResponse:
    """Authenticate with email and password."""
    return await login_user(db, payload)


@router.post("/refresh", response_model=AuthTokenResponse)
async def refresh(
    payload: TokenRefreshRequest,
    db: AsyncSession = Depends(get_db),
) -> AuthTokenResponse:
    """Exchange a valid refresh token for a fresh token pair."""
    return await refresh_user_tokens(db, payload.refresh_token)


@router.post("/logout", response_model=MessageResponse)
async def logout(_current_user: User = Depends(get_current_user)) -> MessageResponse:
    """Acknowledge client-side token disposal."""
    return MessageResponse(message="Logged out successfully.")


@router.post("/forgot-password", response_model=MessageResponse)
async def forgot_password(payload: ForgotPasswordRequest) -> MessageResponse:
    """Accept a password reset request without leaking account existence."""
    _ = payload.email
    return MessageResponse(
        message="If an account matches that email in this deployment, contact your workspace administrator or reset via CLI."
    )


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)) -> UserResponse:
    """Return the authenticated user's profile."""
    return UserResponse.model_validate(current_user)


@router.patch("/me", response_model=UserResponse)
async def update_me(
    payload: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    """Update authenticated user profile fields."""
    updated = await update_user_profile(db, current_user, payload)
    return UserResponse.model_validate(updated)


@router.post("/change-password", response_model=MessageResponse)
async def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    """Update the authenticated user's password."""
    await change_user_password(db, current_user, payload)
    return MessageResponse(message="Password updated successfully.")
