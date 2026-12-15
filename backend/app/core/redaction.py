import json
import re
from typing import Any

_SENSITIVE_KEY_NAMES = {
    "api_key",
    "apikey",
    "authorization",
    "x-api-key",
    "x-agentxray-key",
    "password",
    "secret",
    "access_token",
    "refresh_token",
    "private_key",
}

_SECRET_PATTERNS = [
    re.compile(r"(Bearer\s+)[A-Za-z0-9\-._~+/]+=*", re.IGNORECASE),
    re.compile(r"\bsk-[A-Za-z0-9\-_]{16,}\b"),
    re.compile(r"\bsk-ant-[A-Za-z0-9\-_]{16,}\b"),
    re.compile(r"\bax_live_[A-Za-z0-9\-_]{12,}\b"),
]

MAX_STRING_CHARS = 16_384
MAX_COLLECTION_ITEMS = 200


def redact_string(value: str) -> str:
    """Mask known API key/bearer token patterns inside strings."""
    result = value
    for pattern in _SECRET_PATTERNS:
        if pattern.pattern.startswith("(Bearer"):
            result = pattern.sub(r"\1[REDACTED]", result)
        else:
            result = pattern.sub("[REDACTED]", result)
    if len(result) > MAX_STRING_CHARS:
        return result[:MAX_STRING_CHARS] + "... [TRUNCATED]"
    return result


def sanitize_json_value(
    value: Any,
    *,
    redact_sensitive: bool = True,
    _depth: int = 0,
) -> Any:
    """Recursively sanitize, redact secrets, and bound payload sizes."""
    if _depth > 12:
        return "[MAX_DEPTH]"
    if value is None or isinstance(value, bool | int | float):
        return value
    if isinstance(value, str):
        return redact_string(value) if redact_sensitive else value[:MAX_STRING_CHARS]
    if isinstance(value, list):
        bounded = value[:MAX_COLLECTION_ITEMS]
        out = [
            sanitize_json_value(item, redact_sensitive=redact_sensitive, _depth=_depth + 1)
            for item in bounded
        ]
        if len(value) > MAX_COLLECTION_ITEMS:
            out.append({"_truncated_items": len(value) - MAX_COLLECTION_ITEMS})
        return out
    if isinstance(value, dict):
        result: dict[str, Any] = {}
        for idx, (k, v) in enumerate(value.items()):
            if idx >= MAX_COLLECTION_ITEMS:
                result["_truncated_keys"] = len(value) - MAX_COLLECTION_ITEMS
                break
            key_str = str(k)
            if redact_sensitive and key_str.lower() in _SENSITIVE_KEY_NAMES:
                result[key_str] = "[REDACTED]"
            else:
                result[key_str] = sanitize_json_value(
                    v,
                    redact_sensitive=redact_sensitive,
                    _depth=_depth + 1,
                )
        return result
    return str(value)[:MAX_STRING_CHARS]


def bounded_json_size_ok(payload: Any, max_bytes: int) -> bool:
    """Return True if serialized JSON payload fits within max_bytes."""
    try:
        encoded = json.dumps(payload, default=str).encode("utf-8")
        return len(encoded) <= max_bytes
    except Exception:
        return False
