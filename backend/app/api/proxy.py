from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_project_from_api_key
from app.core.database import get_db
from app.models.project import Project
from app.services.proxy_service import handle_proxy_request

router = APIRouter(tags=["llm-proxy"])


@router.post("/v1/chat/completions")
async def proxy_openai_chat_completions(
    request: Request,
    project: Project = Depends(get_project_from_api_key),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """OpenAI-compatible chat completions reverse proxy (also supports Ollama, vLLM, Gemini)."""
    return await handle_proxy_request(
        request=request,
        db=db,
        project=project,
        endpoint_kind="openai",
        endpoint_path="/v1/chat/completions",
    )


@router.post("/v1/messages")
async def proxy_anthropic_messages(
    request: Request,
    project: Project = Depends(get_project_from_api_key),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Anthropic Messages API compatible reverse proxy."""
    return await handle_proxy_request(
        request=request,
        db=db,
        project=project,
        endpoint_kind="anthropic",
        endpoint_path="/v1/messages",
    )


@router.api_route("/v1/embeddings", methods=["POST"])
async def unsupported_embeddings(
    _project: Project = Depends(get_project_from_api_key),
) -> Response:
    """Return an explicit 501 error for unsupported proxy endpoints."""
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Embeddings proxying is not yet supported by AgentXray; use /v1/spans to record retrieval operations.",
    )
