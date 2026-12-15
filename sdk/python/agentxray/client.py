import contextvars
import functools
import inspect
import logging
import time
import uuid
from collections.abc import AsyncIterator, Callable, Iterator
from contextlib import asynccontextmanager, contextmanager
from datetime import UTC, datetime
from typing import Any, TypeVar

import httpx

logger = logging.getLogger("agentxray.sdk")

_current_trace_id: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "agentxray_trace_id",
    default=None,
)
_current_span_id: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "agentxray_span_id",
    default=None,
)

F = TypeVar("F", bound=Callable[..., Any])


class SpanHandle:
    """Mutable handle yielded by trace/span context managers to attach outputs and metadata."""

    def __init__(
        self,
        *,
        trace_id: str,
        span_id: str,
        parent_span_id: str | None,
        name: str,
        span_type: str,
    ) -> None:
        self.trace_id = trace_id
        self.span_id = span_id
        self.parent_span_id = parent_span_id
        self.name = name
        self.span_type = span_type
        self.status = "ok"
        self.input: dict[str, Any] | None = None
        self.output: dict[str, Any] | None = None
        self.metadata: dict[str, Any] | None = None
        self.error_message: str | None = None

    def set_output(self, output: dict[str, Any]) -> None:
        self.output = output

    def set_metadata(self, metadata: dict[str, Any]) -> None:
        self.metadata = {**(self.metadata or {}), **metadata}


class AgentXray:
    """Lightweight Python SDK for AgentXray trace and span instrumentation."""

    def __init__(
        self,
        api_key: str,
        endpoint: str = "http://localhost:8000",
        *,
        timeout: float = 5.0,
        sync_transport: httpx.BaseTransport | None = None,
        async_transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.api_key = api_key
        self.endpoint = endpoint.rstrip("/")
        self.timeout = timeout
        self._sync_transport = sync_transport
        self._async_transport = async_transport

    def current_trace_id(self) -> str | None:
        """Return the active trace ID from contextvars, if inside a trace."""
        return _current_trace_id.get()

    def current_span_id(self) -> str | None:
        """Return the active span ID from contextvars, if inside a span."""
        return _current_span_id.get()

    def proxy_headers(self) -> dict[str, str]:
        """Return HTTP headers to link an LLM proxy call into the active trace/span."""
        headers = {"X-AgentXray-Key": self.api_key}
        tid = self.current_trace_id()
        sid = self.current_span_id()
        if tid:
            headers["X-AgentXray-Trace-Id"] = tid
        if sid:
            headers["X-AgentXray-Parent-Span-Id"] = sid
        return headers

    def _send_sync(self, payload: dict[str, Any]) -> None:
        try:
            with httpx.Client(
                base_url=self.endpoint,
                timeout=self.timeout,
                transport=self._sync_transport,
            ) as client:
                resp = client.post(
                    "/v1/spans",
                    headers={"X-AgentXray-Key": self.api_key},
                    json=payload,
                )
                if resp.status_code >= 400:
                    logger.warning("AgentXray SDK rejected span (%s): %s", resp.status_code, resp.text)
        except Exception as exc:
            logger.warning("AgentXray SDK failed to send span: %s", exc)

    async def _send_async(self, payload: dict[str, Any]) -> None:
        try:
            async with httpx.AsyncClient(
                base_url=self.endpoint,
                timeout=self.timeout,
                transport=self._async_transport,
            ) as client:
                resp = await client.post(
                    "/v1/spans",
                    headers={"X-AgentXray-Key": self.api_key},
                    json=payload,
                )
                if resp.status_code >= 400:
                    logger.warning("AgentXray SDK rejected async span (%s): %s", resp.status_code, resp.text)
        except Exception as exc:
            logger.warning("AgentXray SDK failed to send async span: %s", exc)

    def _build_payload(
        self,
        *,
        handle: SpanHandle,
        trace_name: str | None,
        started_at: datetime,
        ended_at: datetime,
        duration_ms: float,
        finalize_trace: bool,
        event_type: str,
    ) -> dict[str, Any]:
        return {
            "trace_id": handle.trace_id,
            "trace_name": trace_name,
            "span_id": handle.span_id,
            "parent_span_id": handle.parent_span_id,
            "event_id": f"{handle.span_id}:{event_type}",
            "event_type": event_type,
            "span_type": handle.span_type,
            "name": handle.name,
            "status": handle.status,
            "started_at": started_at.isoformat(),
            "ended_at": ended_at.isoformat(),
            "duration_ms": round(duration_ms, 3),
            "input": handle.input,
            "output": handle.output,
            "metadata": handle.metadata,
            "error_message": handle.error_message,
            "finalize_trace": finalize_trace,
        }

    @contextmanager
    def trace(
        self,
        name: str,
        *,
        trace_id: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> Iterator[SpanHandle]:
        """Start a synchronous top-level trace context."""
        tid = trace_id or str(uuid.uuid4())
        sid = str(uuid.uuid4())
        handle = SpanHandle(
            trace_id=tid,
            span_id=sid,
            parent_span_id=None,
            name=name,
            span_type="trace_root",
        )
        handle.metadata = metadata
        tok_trace = _current_trace_id.set(tid)
        tok_span = _current_span_id.set(sid)
        started_at = datetime.now(UTC)
        start_perf = time.perf_counter()
        try:
            yield handle
        except Exception as exc:
            handle.status = "error"
            handle.error_message = f"{type(exc).__name__}: {exc}"
            raise
        finally:
            ended_at = datetime.now(UTC)
            duration_ms = (time.perf_counter() - start_perf) * 1000.0
            payload = self._build_payload(
                handle=handle,
                trace_name=name,
                started_at=started_at,
                ended_at=ended_at,
                duration_ms=duration_ms,
                finalize_trace=True,
                event_type="trace_completed",
            )
            self._send_sync(payload)
            _current_span_id.reset(tok_span)
            _current_trace_id.reset(tok_trace)

    @contextmanager
    def span(
        self,
        name: str,
        *,
        span_type: str = "custom_span",
        input: dict[str, Any] | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> Iterator[SpanHandle]:
        """Create a synchronous child span bound to the active trace."""
        tid = _current_trace_id.get() or str(uuid.uuid4())
        parent_sid = _current_span_id.get()
        sid = str(uuid.uuid4())
        handle = SpanHandle(
            trace_id=tid,
            span_id=sid,
            parent_span_id=parent_sid,
            name=name,
            span_type=span_type,
        )
        handle.input = input
        handle.metadata = metadata

        tok_trace = _current_trace_id.set(tid)
        tok_span = _current_span_id.set(sid)
        started_at = datetime.now(UTC)
        start_perf = time.perf_counter()
        try:
            yield handle
        except Exception as exc:
            handle.status = "error"
            handle.error_message = f"{type(exc).__name__}: {exc}"
            raise
        finally:
            ended_at = datetime.now(UTC)
            duration_ms = (time.perf_counter() - start_perf) * 1000.0
            payload = self._build_payload(
                handle=handle,
                trace_name=None,
                started_at=started_at,
                ended_at=ended_at,
                duration_ms=duration_ms,
                finalize_trace=False,
                event_type=span_type,
            )
            self._send_sync(payload)
            _current_span_id.reset(tok_span)
            _current_trace_id.reset(tok_trace)

    @asynccontextmanager
    async def atrace(
        self,
        name: str,
        *,
        trace_id: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> AsyncIterator[SpanHandle]:
        """Start an asynchronous top-level trace context."""
        tid = trace_id or str(uuid.uuid4())
        sid = str(uuid.uuid4())
        handle = SpanHandle(
            trace_id=tid,
            span_id=sid,
            parent_span_id=None,
            name=name,
            span_type="trace_root",
        )
        handle.metadata = metadata
        tok_trace = _current_trace_id.set(tid)
        tok_span = _current_span_id.set(sid)
        started_at = datetime.now(UTC)
        start_perf = time.perf_counter()
        try:
            yield handle
        except Exception as exc:
            handle.status = "error"
            handle.error_message = f"{type(exc).__name__}: {exc}"
            raise
        finally:
            ended_at = datetime.now(UTC)
            duration_ms = (time.perf_counter() - start_perf) * 1000.0
            payload = self._build_payload(
                handle=handle,
                trace_name=name,
                started_at=started_at,
                ended_at=ended_at,
                duration_ms=duration_ms,
                finalize_trace=True,
                event_type="trace_completed",
            )
            await self._send_async(payload)
            _current_span_id.reset(tok_span)
            _current_trace_id.reset(tok_trace)

    @asynccontextmanager
    async def aspan(
        self,
        name: str,
        *,
        span_type: str = "custom_span",
        input: dict[str, Any] | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> AsyncIterator[SpanHandle]:
        """Create an asynchronous child span bound to the active trace."""
        tid = _current_trace_id.get() or str(uuid.uuid4())
        parent_sid = _current_span_id.get()
        sid = str(uuid.uuid4())
        handle = SpanHandle(
            trace_id=tid,
            span_id=sid,
            parent_span_id=parent_sid,
            name=name,
            span_type=span_type,
        )
        handle.input = input
        handle.metadata = metadata

        tok_trace = _current_trace_id.set(tid)
        tok_span = _current_span_id.set(sid)
        started_at = datetime.now(UTC)
        start_perf = time.perf_counter()
        try:
            yield handle
        except Exception as exc:
            handle.status = "error"
            handle.error_message = f"{type(exc).__name__}: {exc}"
            raise
        finally:
            ended_at = datetime.now(UTC)
            duration_ms = (time.perf_counter() - start_perf) * 1000.0
            payload = self._build_payload(
                handle=handle,
                trace_name=None,
                started_at=started_at,
                ended_at=ended_at,
                duration_ms=duration_ms,
                finalize_trace=False,
                event_type=span_type,
            )
            await self._send_async(payload)
            _current_span_id.reset(tok_span)
            _current_trace_id.reset(tok_trace)

    def trace_fn(
        self,
        name: str | None = None,
        *,
        span_type: str = "custom_span",
    ) -> Callable[[F], F]:
        """Decorator tracing both synchronous and asynchronous functions."""

        def _decorator(fn: F) -> F:
            span_name = name or fn.__name__
            if inspect.iscoroutinefunction(fn):

                @functools.wraps(fn)
                async def _async_wrapper(*args: Any, **kwargs: Any) -> Any:
                    ctx_mgr = (
                        self.aspan(span_name, span_type=span_type)
                        if self.current_trace_id()
                        else self.atrace(span_name)
                    )
                    async with ctx_mgr:
                        return await fn(*args, **kwargs)

                return _async_wrapper  # type: ignore[return-value]

            @functools.wraps(fn)
            def _sync_wrapper(*args: Any, **kwargs: Any) -> Any:
                ctx_mgr = (
                    self.span(span_name, span_type=span_type)
                    if self.current_trace_id()
                    else self.trace(span_name)
                )
                with ctx_mgr:
                    return fn(*args, **kwargs)

            return _sync_wrapper  # type: ignore[return-value]

        return _decorator
