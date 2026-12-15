from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class LivenessResponse(BaseModel):
    """Lightweight liveness check response."""

    status: Literal["ok"]
    service: str
    version: str


class ReadinessResponse(BaseModel):
    """Detailed readiness check including database connectivity."""

    status: Literal["ok", "degraded"]
    service: str
    version: str
    environment: str
    storage_backend: str
    database_connected: bool
    timestamp: datetime
