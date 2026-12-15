import asyncio
import json
import time
from collections.abc import AsyncIterator, Callable
from datetime import UTC, datetime
from typing import Any
from urllib.parse import urlparse

import httpx
from fastapi import HTTPException, Request, Response, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import get_settings
from app.core.database import AsyncSessionLocal
from app.instrumentation.anthropic import AnthropicAdapter
from app.instrumentation.base import ProviderAdapter
from app.instrumentation.openai import OpenAIAdapter
from app.instrumentation.tool_calls import record_model_tool_calls
from app.models.project import Project, ProviderConfig
from app.models.telemetry import Trace
from app.services.event_service import emit_event
from app.services.project_service import DEFAULT_PROVIDER_ENDPOINTS
from app.services.trace_service import (
    create_or_update_span,
    ensure_trace,
    finalize_trace_metrics,
)

_SUPPORTED_PROVIDERS = {"openai", "anthropic", "gemini", "ollama", "vllm"}

_FORWARDED_RESPONSE_HEADERS = {
    "content-type",
    "x-request-id",
    "openai-processing-ms",
    "openai-version",
    "anthropic-ratelimit-requests-remaining",
    "anthropic-ratelimit-tokens-remaining",
}


def get_session_factory(request: Request) -> async_sessionmaker[AsyncSession]:
    """Return app-configured session factory (allows test fixture overrides)."""
    factory = getattr(request.app.state, "session_factory", None)
    return factory if factory is not None else AsyncSessionLocal


def infer_provider(
    *,
    explicit_provider: str | None,
    endpoint_kind: str,
    model: str | None,
) -> str:
    """Resolve provider name from explicit header, endpoint kind, or model prefix."""
    if explicit_provider:
        norm = explicit_provider.lower().strip()
        if norm not in _SUPPORTED_PROVIDERS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported provider '{explicit_provider}'. Supported: {sorted(_SUPPORTED_PROVIDERS)}",
            )
        return norm

    if endpoint_kind == "anthropic":
        return "anthropic"

    norm_model = (model or "").lower().strip()
    if norm_model.startswith("gemini"):
        return "gemini"
    if norm_model.startswith("claude"):
        return "anthropic"
    return "openai"


def get_adapter(provider: str, endpoint_kind: str) -> ProviderAdapter:
    """Return the provider-specific instrumentation adapter."""
    if endpoint_kind == "anthropic" or provider == "anthropic":
        return AnthropicAdapter()
    return OpenAIAdapter(provider_name=provider)


def _validate_base_url(url: str) -> str:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Upstream provider base URL must be a valid http(s) URL.",
        )
    return url.rstrip("/")


async def resolve_upstream_url(
    db: AsyncSession,
    *,
    project: Project,
    provider: str,
    endpoint_path: str,
    explicit_base_url: str | None,
) -> str:
    """Resolve full upstream URL from header override, project config, or default."""
    if explicit_base_url:
        base = _validate_base_url(explicit_base_url)
    else:
        cfg = await db.scalar(
            select(ProviderConfig).where(
                ProviderConfig.project_id == project.id,
                ProviderConfig.provider == provider,
            )
        )
        if cfg is not None:
            if not cfg.is_enabled:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"Provider '{provider}' is disabled for this project.",
                )
            base = _validate_base_url(cfg.base_url)
        else:
            base = DEFAULT_PROVIDER_ENDPOINTS[provider]

    # Avoid duplicating /v1 when base URL already ends with /v1 or /v1beta/openai
    if endpoint_path.startswith("/v1/") and (
        base.endswith("/v1") or base.endswith("/openai")
    ):
        suffix = endpoint_path[3:]
        return f"{base}{suffix}"
    return f"{base}{endpoint_path}"


def _filter_response_headers(headers: httpx.Headers) -> dict[str, str]:
    filtered: dict[str, str] = {}
    for k, v in headers.items():
        if k.lower() in _FORWARDED_RESPONSE_HEADERS:
            filtered[k] = v
    return filtered


def _obtain_http_client(request: Request) -> tuple[httpx.AsyncClient, bool]:
    """Return injected test/app HTTP client or create a per-request client."""
    injected: httpx.AsyncClient | None = getattr(request.app.state, "proxy_http_client", None)
    if injected is not None:
        return injected, False
    return httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=10.0)), True


async def handle_proxy_request(
    *,
    request: Request,
    db: AsyncSession,
    project: Project,
    endpoint_kind: str,
    endpoint_path: str,
) -> Response:
    """Proxy an OpenAI or Anthropic compatible LLM request with zero-buffer streaming."""
    settings = get_settings()
    raw_body = await request.body()
    if len(raw_body) > settings.max_payload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Request payload exceeds configured MAX_PAYLOAD_BYTES limit.",
        )

    try:
        payload = json.loads(raw_body)
    except json.JSONDecodeError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Request body must be valid JSON.",
        ) from exc

    if not isinstance(payload, dict):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Request JSON root must be an object.",
        )

    explicit_provider = request.headers.get("X-AgentXray-Provider")
    explicit_base_url = request.headers.get("X-AgentXray-Base-URL")
    incoming_trace_id = request.headers.get("X-AgentXray-Trace-Id")
    parent_span_id = request.headers.get("X-AgentXray-Parent-Span-Id")
    trace_name = request.headers.get("X-AgentXray-Trace-Name") or f"proxy:{endpoint_path}"

    provider = infer_provider(
        explicit_provider=explicit_provider,
        endpoint_kind=endpoint_kind,
        model=payload.get("model"),
    )
    adapter = get_adapter(provider, endpoint_kind)
    req_meta = adapter.extract_request_metadata(payload)
    model_name = req_meta.get("model")
    is_stream = bool(req_meta.get("stream", False))

    target_url = await resolve_upstream_url(
        db,
        project=project,
        provider=provider,
        endpoint_path=endpoint_path,
        explicit_base_url=explicit_base_url,
    )
    upstream_headers = adapter.build_upstream_headers(dict(request.headers))

    started_at = datetime.now(UTC)
    start_perf = time.perf_counter()

    trace, trace_created = await ensure_trace(
        db,
        project=project,
        trace_id=incoming_trace_id,
        name=trace_name,
        provider=provider,
        model=model_name,
        started_at=started_at,
        metadata={"endpoint": endpoint_path, "stream": is_stream},
    )
    if trace_created:
        await emit_event(
            db,
            project=project,
            trace_id=trace.id,
            event_type="trace_started",
            status="running",
            provider=provider,
            model=model_name,
            timestamp=started_at,
            payload={"name": trace.name, "endpoint": endpoint_path},
        )

    llm_span = await create_or_update_span(
        db,
        project=project,
        trace_id=trace.id,
        parent_span_id=parent_span_id,
        span_type="llm_request",
        name=f"{provider}:{model_name or 'unknown'}",
        span_status="running",
        provider=provider,
        model=model_name,
        started_at=started_at,
        input_data=payload,
        metadata={
            "endpoint": endpoint_path,
            "stream": is_stream,
            "tool_names": req_meta.get("tool_names", []),
            "message_count": req_meta.get("message_count", 0),
        },
    )
    await emit_event(
        db,
        project=project,
        trace_id=trace.id,
        span_id=llm_span.id,
        parent_span_id=parent_span_id,
        event_type="llm_request",
        status="running",
        provider=provider,
        model=model_name,
        timestamp=started_at,
        payload={
            "model": model_name,
            "stream": is_stream,
            "tool_names": req_meta.get("tool_names", []),
        },
    )
    await db.commit()

    http_client, owns_client = _obtain_http_client(request)
    if not is_stream:
        try:
            upstream_resp = await http_client.post(
                target_url,
                headers=upstream_headers,
                content=raw_body,
            )
        except httpx.TimeoutException as exc:
            await _record_proxy_failure(
                db,
                project=project,
                trace=trace,
                span_id=llm_span.id,
                parent_span_id=parent_span_id,
                provider=provider,
                model=model_name,
                start_perf=start_perf,
                error_message="Upstream provider request timed out.",
            )
            if owns_client:
                await http_client.aclose()
            raise HTTPException(
                status_code=status.HTTP_504_GATEWAY_TIMEOUT,
                detail="Upstream LLM provider timed out.",
            ) from exc
        except httpx.HTTPError as exc:
            await _record_proxy_failure(
                db,
                project=project,
                trace=trace,
                span_id=llm_span.id,
                parent_span_id=parent_span_id,
                provider=provider,
                model=model_name,
                start_perf=start_perf,
                error_message=f"Upstream connection error: {type(exc).__name__}",
            )
            if owns_client:
                await http_client.aclose()
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to reach upstream LLM provider.",
            ) from exc
        finally:
            if owns_client:
                await http_client.aclose()

        ended_at = datetime.now(UTC)
        duration_ms = (time.perf_counter() - start_perf) * 1000.0
        resp_bytes = upstream_resp.content
        parsed_json: dict[str, Any] | None = None
        try:
            maybe_json = json.loads(resp_bytes)
            if isinstance(maybe_json, dict):
                parsed_json = maybe_json
        except json.JSONDecodeError:
            parsed_json = None

        if upstream_resp.status_code >= 400:
            err_msg = (
                (parsed_json.get("error", {}).get("message") if isinstance(parsed_json, dict) and isinstance(parsed_json.get("error"), dict) else None)
                or f"Upstream returned HTTP {upstream_resp.status_code}"
            )
            await _record_proxy_failure(
                db,
                project=project,
                trace=trace,
                span_id=llm_span.id,
                parent_span_id=parent_span_id,
                provider=provider,
                model=model_name,
                start_perf=start_perf,
                error_message=err_msg,
                output_data=parsed_json,
            )
            return Response(
                content=resp_bytes,
                status_code=upstream_resp.status_code,
                headers=_filter_response_headers(upstream_resp.headers),
                media_type=upstream_resp.headers.get("content-type", "application/json"),
            )

        parsed_res = (
            adapter.parse_response_payload(parsed_json)
            if parsed_json is not None
            else adapter.parse_response_payload({})
        )
        final_model = parsed_res.model or model_name
        if final_model and not trace.model:
            trace.model = final_model
        tps = (
            (parsed_res.output_tokens / (duration_ms / 1000.0))
            if parsed_res.output_tokens and duration_ms > 0
            else None
        )

        await create_or_update_span(
            db,
            project=project,
            trace_id=trace.id,
            span_id=llm_span.id,
            parent_span_id=parent_span_id,
            span_type="llm_request",
            name=f"{provider}:{final_model or 'unknown'}",
            span_status="error" if parsed_res.error_message else "ok",
            provider=provider,
            model=final_model,
            ended_at=ended_at,
            duration_ms=round(duration_ms, 3),
            tokens_per_second=round(tps, 2) if tps is not None else None,
            input_tokens=parsed_res.input_tokens,
            output_tokens=parsed_res.output_tokens,
            cached_tokens=parsed_res.cached_tokens,
            output_data=parsed_res.output_payload,
            metadata={"finish_reason": parsed_res.finish_reason},
            error_message=parsed_res.error_message,
        )

        if parsed_res.tool_calls:
            await record_model_tool_calls(
                db,
                project=project,
                trace_id=trace.id,
                parent_span_id=llm_span.id,
                provider=provider,
                model=final_model,
                tool_calls=parsed_res.tool_calls,
                timestamp=ended_at,
            )

        await emit_event(
            db,
            project=project,
            trace_id=trace.id,
            span_id=llm_span.id,
            parent_span_id=parent_span_id,
            event_type="llm_response",
            status="error" if parsed_res.error_message else "ok",
            provider=provider,
            model=final_model,
            timestamp=ended_at,
            duration_ms=round(duration_ms, 3),
            payload={
                "input_tokens": parsed_res.input_tokens,
                "output_tokens": parsed_res.output_tokens,
                "finish_reason": parsed_res.finish_reason,
                "tool_call_count": len(parsed_res.tool_calls),
            },
        )
        await finalize_trace_metrics(
            db,
            project=project,
            trace=trace,
            trace_status="error" if parsed_res.error_message else "ok",
            ended_at=ended_at,
            duration_ms=round(duration_ms, 3),
            input_tokens=parsed_res.input_tokens,
            output_tokens=parsed_res.output_tokens,
            cached_tokens=parsed_res.cached_tokens,
            error_message=parsed_res.error_message,
        )
        await db.commit()

        return Response(
            content=resp_bytes,
            status_code=upstream_resp.status_code,
            headers=_filter_response_headers(upstream_resp.headers),
            media_type=upstream_resp.headers.get("content-type", "application/json"),
        )

    # Streaming SSE mode: open upstream stream immediately without buffering chunks.
    try:
        upstream_req = http_client.build_request(
            "POST",
            target_url,
            headers=upstream_headers,
            content=raw_body,
        )
        upstream_resp = await http_client.send(upstream_req, stream=True)
    except httpx.TimeoutException as exc:
        await _record_proxy_failure(
            db,
            project=project,
            trace=trace,
            span_id=llm_span.id,
            parent_span_id=parent_span_id,
            provider=provider,
            model=model_name,
            start_perf=start_perf,
            error_message="Upstream streaming connection timed out.",
        )
        if owns_client:
            await http_client.aclose()
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Upstream LLM provider timed out.",
        ) from exc
    except httpx.HTTPError as exc:
        await _record_proxy_failure(
            db,
            project=project,
            trace=trace,
            span_id=llm_span.id,
            parent_span_id=parent_span_id,
            provider=provider,
            model=model_name,
            start_perf=start_perf,
            error_message=f"Upstream streaming error: {type(exc).__name__}",
        )
        if owns_client:
            await http_client.aclose()
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to connect to upstream LLM provider.",
        ) from exc

    if upstream_resp.status_code >= 400:
        err_bytes = await upstream_resp.aread()
        await upstream_resp.aclose()
        if owns_client:
            await http_client.aclose()
        await _record_proxy_failure(
            db,
            project=project,
            trace=trace,
            span_id=llm_span.id,
            parent_span_id=parent_span_id,
            provider=provider,
            model=model_name,
            start_perf=start_perf,
            error_message=f"Upstream returned HTTP {upstream_resp.status_code}",
        )
        return Response(
            content=err_bytes,
            status_code=upstream_resp.status_code,
            headers=_filter_response_headers(upstream_resp.headers),
            media_type=upstream_resp.headers.get("content-type", "application/json"),
        )

    session_factory = get_session_factory(request)
    stream_parser = adapter.create_stream_parser(initial_model=model_name)

    async def _stream_generator() -> AsyncIterator[bytes]:
        ttft_ms: float | None = None
        stream_error: str | None = None
        cancelled = False
        try:
            async for chunk in upstream_resp.aiter_raw():
                if not chunk:
                    continue
                if stream_parser.feed_bytes(chunk) and ttft_ms is None:
                    ttft_ms = (time.perf_counter() - start_perf) * 1000.0
                yield chunk
            stream_parser.finalize_tail()
        except asyncio.CancelledError:
            cancelled = True
            stream_error = "Client cancelled streaming request."
            raise
        except Exception as exc:
            stream_error = f"Streaming interrupted: {type(exc).__name__}"
        finally:
            await upstream_resp.aclose()
            if owns_client:
                await http_client.aclose()
            await _finalize_streaming_trace(
                session_factory=session_factory,
                project_id=project.id,
                trace_id=trace.id,
                span_id=llm_span.id,
                parent_span_id=parent_span_id,
                provider=provider,
                fallback_model=model_name,
                start_perf=start_perf,
                ttft_ms=ttft_ms,
                stream_parser=stream_parser,
                stream_error=stream_error,
                cancelled=cancelled,
            )

    headers = _filter_response_headers(upstream_resp.headers)
    headers["X-AgentXray-Trace-Id"] = trace.id
    headers["X-AgentXray-Span-Id"] = llm_span.id
    return StreamingResponse(
        _stream_generator(),
        status_code=upstream_resp.status_code,
        headers=headers,
        media_type=upstream_resp.headers.get("content-type", "text/event-stream"),
    )


async def _record_proxy_failure(
    db: AsyncSession,
    *,
    project: Project,
    trace: Trace,
    span_id: str,
    parent_span_id: str | None,
    provider: str,
    model: str | None,
    start_perf: float,
    error_message: str,
    output_data: dict[str, Any] | None = None,
) -> None:
    ended_at = datetime.now(UTC)
    duration_ms = round((time.perf_counter() - start_perf) * 1000.0, 3)
    await create_or_update_span(
        db,
        project=project,
        trace_id=trace.id,
        span_id=span_id,
        parent_span_id=parent_span_id,
        span_type="llm_request",
        name=f"{provider}:{model or 'unknown'}",
        span_status="error",
        provider=provider,
        model=model,
        ended_at=ended_at,
        duration_ms=duration_ms,
        output_data=output_data,
        error_message=error_message,
    )
    await finalize_trace_metrics(
        db,
        project=project,
        trace=trace,
        trace_status="error",
        ended_at=ended_at,
        duration_ms=duration_ms,
        error_message=error_message,
    )
    await db.commit()


async def _finalize_streaming_trace(
    *,
    session_factory: Callable[[], AsyncSession],
    project_id: str,
    trace_id: str,
    span_id: str,
    parent_span_id: str | None,
    provider: str,
    fallback_model: str | None,
    start_perf: float,
    ttft_ms: float | None,
    stream_parser: Any,
    stream_error: str | None,
    cancelled: bool,
) -> None:
    ended_at = datetime.now(UTC)
    duration_ms = round((time.perf_counter() - start_perf) * 1000.0, 3)
    parsed_res = stream_parser.to_result()
    final_error = stream_error or parsed_res.error_message
    final_status = "cancelled" if cancelled else ("error" if final_error else "ok")
    final_model = parsed_res.model or fallback_model
    tps = (
        (parsed_res.output_tokens / (duration_ms / 1000.0))
        if parsed_res.output_tokens and duration_ms > 0
        else None
    )

    async with session_factory() as session:
        project = await session.scalar(select(Project).where(Project.id == project_id))
        trace = await session.scalar(select(Trace).where(Trace.id == trace_id))
        if project is None or trace is None:
            return
        if final_model and not trace.model:
            trace.model = final_model

        if ttft_ms is not None:
            await emit_event(
                session,
                project=project,
                trace_id=trace.id,
                span_id=span_id,
                parent_span_id=parent_span_id,
                event_type="token_stream",
                status="ok",
                provider=provider,
                model=final_model,
                timestamp=ended_at,
                duration_ms=round(ttft_ms, 3),
                payload={"ttft_ms": round(ttft_ms, 3)},
            )

        await create_or_update_span(
            session,
            project=project,
            trace_id=trace.id,
            span_id=span_id,
            parent_span_id=parent_span_id,
            span_type="llm_request",
            name=f"{provider}:{final_model or 'unknown'}",
            span_status=final_status,
            provider=provider,
            model=final_model,
            ended_at=ended_at,
            duration_ms=duration_ms,
            ttft_ms=round(ttft_ms, 3) if ttft_ms is not None else None,
            tokens_per_second=round(tps, 2) if tps is not None else None,
            input_tokens=parsed_res.input_tokens,
            output_tokens=parsed_res.output_tokens,
            cached_tokens=parsed_res.cached_tokens,
            output_data=parsed_res.output_payload,
            metadata={"finish_reason": parsed_res.finish_reason, "stream": True},
            error_message=final_error,
        )

        if parsed_res.tool_calls:
            await record_model_tool_calls(
                session,
                project=project,
                trace_id=trace.id,
                parent_span_id=span_id,
                provider=provider,
                model=final_model,
                tool_calls=parsed_res.tool_calls,
                timestamp=ended_at,
            )

        await emit_event(
            session,
            project=project,
            trace_id=trace.id,
            span_id=span_id,
            parent_span_id=parent_span_id,
            event_type="llm_response",
            status=final_status,
            provider=provider,
            model=final_model,
            timestamp=ended_at,
            duration_ms=duration_ms,
            payload={
                "ttft_ms": round(ttft_ms, 3) if ttft_ms is not None else None,
                "input_tokens": parsed_res.input_tokens,
                "output_tokens": parsed_res.output_tokens,
                "finish_reason": parsed_res.finish_reason,
                "tool_call_count": len(parsed_res.tool_calls),
            },
        )
        await finalize_trace_metrics(
            session,
            project=project,
            trace=trace,
            trace_status=final_status,
            ended_at=ended_at,
            duration_ms=duration_ms,
            input_tokens=parsed_res.input_tokens,
            output_tokens=parsed_res.output_tokens,
            cached_tokens=parsed_res.cached_tokens,
            error_message=final_error,
        )
        await session.commit()
