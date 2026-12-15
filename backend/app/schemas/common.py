from pydantic import BaseModel


class ErrorResponse(BaseModel):
    """Standardized error envelope returned by AgentXray API endpoints."""

    detail: str
    code: str = "error"
    request_id: str | None = None
