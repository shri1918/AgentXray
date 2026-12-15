import json
from typing import Any

from app.instrumentation.base import (
    ParsedLLMResult,
    ParsedToolCall,
    ProviderAdapter,
    SseStreamParser,
)

_STRIPPED_HEADERS = {
    "host",
    "content-length",
    "connection",
    "keep-alive",
    "transfer-encoding",
    "x-agentxray-key",
    "x-agentxray-provider",
    "x-agentxray-base-url",
    "x-agentxray-trace-id",
    "x-agentxray-parent-span-id",
    "x-agentxray-trace-name",
}


class OpenAISseParser(SseStreamParser):
    """Incremental parser for OpenAI-compatible SSE streams (OpenAI, Ollama, vLLM, Gemini)."""

    def __init__(self, initial_model: str | None = None) -> None:
        super().__init__(initial_model=initial_model)
        self.text_parts: list[str] = []
        self._tool_calls_by_index: dict[int, dict[str, Any]] = {}

    def _process_line(self, line: str) -> bool:
        if not line.startswith("data:"):
            return False
        data_str = line[5:].strip()
        if not data_str or data_str == "[DONE]":
            return False
        try:
            event = json.loads(data_str)
        except json.JSONDecodeError:
            return False

        if "error" in event and isinstance(event["error"], dict):
            self.error_message = str(event["error"].get("message") or event["error"])
            return False

        if event.get("model"):
            self.model = str(event["model"])

        usage = event.get("usage")
        if isinstance(usage, dict):
            if usage.get("prompt_tokens") is not None:
                self.input_tokens = int(usage["prompt_tokens"])
            if usage.get("completion_tokens") is not None:
                self.output_tokens = int(usage["completion_tokens"])
            details = usage.get("prompt_tokens_details")
            if isinstance(details, dict) and details.get("cached_tokens") is not None:
                self.cached_tokens = int(details["cached_tokens"])

        saw_token_here = False
        choices = event.get("choices") or []
        if isinstance(choices, list) and choices:
            choice = choices[0]
            if isinstance(choice, dict):
                if choice.get("finish_reason"):
                    self.finish_reason = str(choice["finish_reason"])
                delta = choice.get("delta") or {}
                if isinstance(delta, dict):
                    content = delta.get("content")
                    if isinstance(content, str) and content:
                        self.text_parts.append(content)
                        if not self.first_token_seen:
                            self.first_token_seen = True
                            saw_token_here = True

                    tool_calls = delta.get("tool_calls") or []
                    if isinstance(tool_calls, list):
                        for tc in tool_calls:
                            if not isinstance(tc, dict):
                                continue
                            idx = int(tc.get("index", 0))
                            acc = self._tool_calls_by_index.setdefault(
                                idx,
                                {"id": None, "name": "", "arguments": ""},
                            )
                            if tc.get("id"):
                                acc["id"] = str(tc["id"])
                            fn = tc.get("function") or {}
                            if isinstance(fn, dict):
                                if fn.get("name"):
                                    acc["name"] += str(fn["name"])
                                if fn.get("arguments"):
                                    acc["arguments"] += str(fn["arguments"])
                            if not self.first_token_seen:
                                self.first_token_seen = True
                                saw_token_here = True

        return saw_token_here

    def to_result(self) -> ParsedLLMResult:
        tool_calls: list[ParsedToolCall] = []
        for idx in sorted(self._tool_calls_by_index):
            raw = self._tool_calls_by_index[idx]
            parsed_args: Any = raw["arguments"]
            if isinstance(parsed_args, str) and parsed_args.strip():
                try:
                    parsed_args = json.loads(parsed_args)
                except json.JSONDecodeError:
                    pass
            tool_calls.append(
                ParsedToolCall(
                    id=raw["id"],
                    name=raw["name"] or f"tool_{idx}",
                    arguments=parsed_args,
                )
            )
        return ParsedLLMResult(
            model=self.model,
            input_tokens=self.input_tokens,
            output_tokens=self.output_tokens,
            cached_tokens=self.cached_tokens,
            finish_reason=self.finish_reason,
            tool_calls=tool_calls,
            output_payload={
                "content": "".join(self.text_parts),
                "finish_reason": self.finish_reason,
                "tool_calls": [
                    {"id": tc.id, "name": tc.name, "arguments": tc.arguments}
                    for tc in tool_calls
                ],
            },
            error_message=self.error_message,
        )


class OpenAIAdapter(ProviderAdapter):
    """Adapter for OpenAI and OpenAI-compatible providers (Ollama, vLLM, Gemini)."""

    def __init__(self, provider_name: str = "openai") -> None:
        self.provider_name = provider_name

    def extract_request_metadata(self, payload: dict[str, Any]) -> dict[str, Any]:
        tools = payload.get("tools") or []
        tool_names = []
        for tool in tools if isinstance(tools, list) else []:
            if isinstance(tool, dict):
                fn = tool.get("function") or {}
                name = fn.get("name") if isinstance(fn, dict) else tool.get("name")
                if name:
                    tool_names.append(str(name))
        return {
            "model": payload.get("model"),
            "stream": bool(payload.get("stream", False)),
            "message_count": len(payload.get("messages") or [])
            if isinstance(payload.get("messages"), list)
            else 0,
            "tool_names": tool_names,
        }

    def build_upstream_headers(self, incoming_headers: dict[str, str]) -> dict[str, str]:
        cleaned: dict[str, str] = {}
        for k, v in incoming_headers.items():
            low = k.lower()
            if low in _STRIPPED_HEADERS:
                continue
            # If caller passed ax_live_* in Authorization, don't leak it upstream.
            if low == "authorization" and "ax_live_" in v:
                continue
            cleaned[k] = v
        cleaned.setdefault("Content-Type", "application/json")
        return cleaned

    def parse_response_payload(self, payload: dict[str, Any]) -> ParsedLLMResult:
        if "error" in payload and isinstance(payload["error"], dict):
            return ParsedLLMResult(
                model=payload.get("model"),
                error_message=str(payload["error"].get("message") or payload["error"]),
            )

        usage = payload.get("usage") or {}
        details = usage.get("prompt_tokens_details") or {}
        choices = payload.get("choices") or []
        first_choice = choices[0] if isinstance(choices, list) and choices else {}
        message = first_choice.get("message") or {}
        tool_calls: list[ParsedToolCall] = []
        for tc in message.get("tool_calls") or []:
            if not isinstance(tc, dict):
                continue
            fn = tc.get("function") or {}
            raw_args = fn.get("arguments")
            parsed_args: Any = raw_args
            if isinstance(raw_args, str) and raw_args.strip():
                try:
                    parsed_args = json.loads(raw_args)
                except json.JSONDecodeError:
                    pass
            tool_calls.append(
                ParsedToolCall(
                    id=tc.get("id"),
                    name=str(fn.get("name") or "unknown_tool"),
                    arguments=parsed_args,
                )
            )

        return ParsedLLMResult(
            model=payload.get("model"),
            input_tokens=usage.get("prompt_tokens"),
            output_tokens=usage.get("completion_tokens"),
            cached_tokens=details.get("cached_tokens") if isinstance(details, dict) else None,
            finish_reason=first_choice.get("finish_reason"),
            tool_calls=tool_calls,
            output_payload={
                "content": message.get("content"),
                "finish_reason": first_choice.get("finish_reason"),
                "tool_calls": [
                    {"id": tc.id, "name": tc.name, "arguments": tc.arguments}
                    for tc in tool_calls
                ],
            },
        )

    def create_stream_parser(self, initial_model: str | None = None) -> SseStreamParser:
        return OpenAISseParser(initial_model=initial_model)
