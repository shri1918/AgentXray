import json
from typing import Any

from app.instrumentation.base import (
    ParsedLLMResult,
    ParsedToolCall,
    ProviderAdapter,
    SseStreamParser,
)
from app.instrumentation.openai import _STRIPPED_HEADERS


class AnthropicSseParser(SseStreamParser):
    """Incremental parser for Anthropic Messages SSE events."""

    def __init__(self, initial_model: str | None = None) -> None:
        super().__init__(initial_model=initial_model)
        self._current_event: str | None = None
        self.text_parts: list[str] = []
        self._tool_blocks: dict[int, dict[str, Any]] = {}

    def _process_line(self, line: str) -> bool:
        if line.startswith("event:"):
            self._current_event = line[6:].strip()
            return False
        if not line.startswith("data:"):
            return False

        data_str = line[5:].strip()
        if not data_str:
            return False
        try:
            payload = json.loads(data_str)
        except json.JSONDecodeError:
            return False

        event_type = payload.get("type") or self._current_event
        saw_token_here = False

        if event_type == "error":
            err = payload.get("error") or payload
            self.error_message = str(err.get("message") if isinstance(err, dict) else err)
            return False

        if event_type == "message_start":
            msg = payload.get("message") or {}
            if msg.get("model"):
                self.model = str(msg["model"])
            usage = msg.get("usage") or {}
            if usage.get("input_tokens") is not None:
                self.input_tokens = int(usage["input_tokens"])
            if usage.get("cache_read_input_tokens") is not None:
                self.cached_tokens = int(usage["cache_read_input_tokens"])

        elif event_type == "content_block_start":
            idx = int(payload.get("index", 0))
            block = payload.get("content_block") or {}
            if block.get("type") == "tool_use":
                self._tool_blocks[idx] = {
                    "id": block.get("id"),
                    "name": block.get("name") or f"tool_{idx}",
                    "arguments": "",
                    "initial_input": block.get("input"),
                }
                if not self.first_token_seen:
                    self.first_token_seen = True
                    saw_token_here = True

        elif event_type == "content_block_delta":
            idx = int(payload.get("index", 0))
            delta = payload.get("delta") or {}
            delta_type = delta.get("type")
            if delta_type == "text_delta" and delta.get("text"):
                self.text_parts.append(str(delta["text"]))
                if not self.first_token_seen:
                    self.first_token_seen = True
                    saw_token_here = True
            elif delta_type == "input_json_delta" and delta.get("partial_json") is not None:
                block_acc = self._tool_blocks.setdefault(
                    idx,
                    {"id": None, "name": f"tool_{idx}", "arguments": "", "initial_input": None},
                )
                block_acc["arguments"] += str(delta["partial_json"])
                if not self.first_token_seen:
                    self.first_token_seen = True
                    saw_token_here = True

        elif event_type == "message_delta":
            delta = payload.get("delta") or {}
            if delta.get("stop_reason"):
                self.finish_reason = str(delta["stop_reason"])
            usage = payload.get("usage") or {}
            if usage.get("output_tokens") is not None:
                self.output_tokens = int(usage["output_tokens"])

        return saw_token_here

    def to_result(self) -> ParsedLLMResult:
        tool_calls: list[ParsedToolCall] = []
        for idx in sorted(self._tool_blocks):
            raw = self._tool_blocks[idx]
            raw_args = raw["arguments"]
            parsed_args: Any = raw["initial_input"] if raw["initial_input"] else raw_args
            if isinstance(raw_args, str) and raw_args.strip():
                try:
                    parsed_args = json.loads(raw_args)
                except json.JSONDecodeError:
                    parsed_args = raw_args
            tool_calls.append(
                ParsedToolCall(
                    id=raw["id"],
                    name=str(raw["name"]),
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
                "stop_reason": self.finish_reason,
                "tool_calls": [
                    {"id": tc.id, "name": tc.name, "arguments": tc.arguments}
                    for tc in tool_calls
                ],
            },
            error_message=self.error_message,
        )


class AnthropicAdapter(ProviderAdapter):
    """Adapter for Anthropic Messages API (/v1/messages)."""

    provider_name = "anthropic"

    def extract_request_metadata(self, payload: dict[str, Any]) -> dict[str, Any]:
        tools = payload.get("tools") or []
        tool_names = [
            str(tool["name"])
            for tool in (tools if isinstance(tools, list) else [])
            if isinstance(tool, dict) and tool.get("name")
        ]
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
            if low == "authorization" and "ax_live_" in v:
                continue
            cleaned[k] = v
        cleaned.setdefault("Content-Type", "application/json")
        cleaned.setdefault("anthropic-version", "2023-06-01")
        return cleaned

    def parse_response_payload(self, payload: dict[str, Any]) -> ParsedLLMResult:
        if payload.get("type") == "error" or "error" in payload:
            err = payload.get("error") or payload
            return ParsedLLMResult(
                model=payload.get("model"),
                error_message=str(err.get("message") if isinstance(err, dict) else err),
            )

        usage = payload.get("usage") or {}
        content_blocks = payload.get("content") or []
        text_parts: list[str] = []
        tool_calls: list[ParsedToolCall] = []

        for block in content_blocks if isinstance(content_blocks, list) else []:
            if not isinstance(block, dict):
                continue
            if block.get("type") == "text":
                text_parts.append(str(block.get("text") or ""))
            elif block.get("type") == "tool_use":
                tool_calls.append(
                    ParsedToolCall(
                        id=block.get("id"),
                        name=str(block.get("name") or "unknown_tool"),
                        arguments=block.get("input"),
                    )
                )

        return ParsedLLMResult(
            model=payload.get("model"),
            input_tokens=usage.get("input_tokens"),
            output_tokens=usage.get("output_tokens"),
            cached_tokens=usage.get("cache_read_input_tokens"),
            finish_reason=payload.get("stop_reason"),
            tool_calls=tool_calls,
            output_payload={
                "content": "".join(text_parts),
                "stop_reason": payload.get("stop_reason"),
                "tool_calls": [
                    {"id": tc.id, "name": tc.name, "arguments": tc.arguments}
                    for tc in tool_calls
                ],
            },
        )

    def create_stream_parser(self, initial_model: str | None = None) -> SseStreamParser:
        return AnthropicSseParser(initial_model=initial_model)
