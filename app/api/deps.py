import jwt
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import API_KEY_PREFIX, decode_jwt_token
from app.models.auth import User
from app.models.project import Project
from app.services.project_service import resolve_project_by_api_key

_bearer_scheme = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Authenticate a platform user from a Bearer access JWT."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
        )

    token = credentials.credentials
    if token.startswith(API_KEY_PREFIX):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Project API keys cannot be used for user platform endpoints.",
        )

    try:
        claims = decode_jwt_token(token)
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
        ) from exc

    if claims.get("type") != "access" or not claims.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid access token type.",
        )

    user = await db.scalar(select(User).where(User.id == claims["sub"]))
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive.",
        )
    return user


async def get_project_from_api_key(
    x_agentxray_key: str | None = Header(default=None, alias="X-AgentXray-Key"),
    authorization: str | None = Header(default=None),
    db: AsyncSession = Depends(get_db),
) -> Project:
    """Authenticate an AI application or SDK using an ax_live_* project API key."""
    candidate_key: str | None = x_agentxray_key
    if candidate_key is None and authorization:
        scheme, _, value = authorization.partition(" ")
        if scheme.lower() == "bearer" and value.startswith(API_KEY_PREFIX):
            candidate_key = value.strip()

    if not candidate_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing AgentXray project API key (use X-AgentXray-Key or Bearer ax_live_*).",
        )

    return await resolve_project_by_api_key(db, candidate_key.strip())
