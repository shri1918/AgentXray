from datetime import UTC, datetime
from typing import Any

from app.schemas.telemetry import SpanIngestItem


def _decode_otlp_attr_value(val: dict[str, Any]) -> Any:
    if "stringValue" in val:
        return val["stringValue"]
    if "intValue" in val:
        return int(val["intValue"])
    if "doubleValue" in val:
        return float(val["doubleValue"])
    if "boolValue" in val:
        return bool(val["boolValue"])
    if "arrayValue" in val:
        return [
            _decode_otlp_attr_value(item)
            for item in val["arrayValue"].get("values", [])
            if isinstance(item, dict)
        ]
    if "kvlistValue" in val:
        return {
            item["key"]: _decode_otlp_attr_value(item.get("value", {}))
            for item in val["kvlistValue"].get("values", [])
            if isinstance(item, dict) and "key" in item
        }
    return None


def _attrs_to_dict(attrs: list[dict[str, Any]] | None) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for item in attrs or []:
        if isinstance(item, dict) and "key" in item:
            val = item.get("value")
            result[str(item["key"])] = (
                _decode_otlp_attr_value(val) if isinstance(val, dict) else val
            )
    return result


def _nano_to_datetime(raw: str | int | None) -> datetime | None:
    if raw is None:
        return None
    try:
        ns = int(raw)
        return datetime.fromtimestamp(ns / 1_000_000_000.0, tz=UTC)
    except (ValueError, TypeError):
        return None


def parse_otlp_trace_payload(payload: dict[str, Any]) -> list[SpanIngestItem]:
    """Convert an OTLP/HTTP JSON ExportTraceServiceRequest into SpanIngestItems."""
    items: list[SpanIngestItem] = []
    for res_span in payload.get("resourceSpans") or []:
        if not isinstance(res_span, dict):
            continue
        res_attrs = _attrs_to_dict(
            (res_span.get("resource") or {}).get("attributes")
            if isinstance(res_span.get("resource"), dict)
            else None
        )
        service_name = res_attrs.get("service.name")

        for scope_span in res_span.get("scopeSpans") or []:
            if not isinstance(scope_span, dict):
                continue
            for span in scope_span.get("spans") or []:
                if not isinstance(span, dict):
                    continue
                attrs = _attrs_to_dict(span.get("attributes"))
                start_dt = _nano_to_datetime(span.get("startTimeUnixNano"))
                end_dt = _nano_to_datetime(span.get("endTimeUnixNano"))
                duration_ms: float | None = None
                if start_dt and end_dt:
                    duration_ms = max(0.0, (end_dt - start_dt).total_seconds() * 1000.0)

                status_obj = span.get("status") or {}
                status_code = status_obj.get("code") if isinstance(status_obj, dict) else None
                is_error = status_code in {2, "STATUS_CODE_ERROR", "ERROR"}
                err_msg = status_obj.get("message") if isinstance(status_obj, dict) and is_error else None

                provider = attrs.get("gen_ai.system") or attrs.get("llm.provider")
                model = attrs.get("gen_ai.request.model") or attrs.get("llm.model")
                in_tokens = attrs.get("gen_ai.usage.input_tokens")
                out_tokens = attrs.get("gen_ai.usage.output_tokens")

                span_type = "custom_span"
                if attrs.get("db.system"):
                    span_type = "database_query"
                elif provider or model:
                    span_type = "llm_request"

                trace_id = str(span.get("traceId") or "")
                span_id = str(span.get("spanId") or "")
                parent_span_id = span.get("parentSpanId") or None

                items.append(
                    SpanIngestItem(
                        trace_id=trace_id or None,
                        trace_name=str(service_name or span.get("name") or "otlp-trace"),
                        span_id=span_id or None,
                        parent_span_id=str(parent_span_id) if parent_span_id else None,
                        event_id=f"otlp:{trace_id}:{span_id}" if trace_id and span_id else None,
                        event_type=span_type,
                        span_type=span_type,
                        name=str(span.get("name") or "otlp-span"),
                        status="error" if is_error else "ok",
                        provider=str(provider) if provider else None,
                        model=str(model) if model else None,
                        started_at=start_dt,
                        ended_at=end_dt,
                        duration_ms=round(duration_ms, 3) if duration_ms is not None else None,
                        input_tokens=int(in_tokens) if isinstance(in_tokens, int) else None,
                        output_tokens=int(out_tokens) if isinstance(out_tokens, int) else None,
                        metadata={"otlp_attributes": attrs, "resource": res_attrs},
                        error_message=str(err_msg) if err_msg else None,
                    )
                )
    return items
