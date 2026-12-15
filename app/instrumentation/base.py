from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any


@dataclass
class ParsedToolCall:
    """Normalized tool call emitted by an LLM provider."""

    id: str | None
    name: str
    arguments: Any


@dataclass
class ParsedLLMResult:
    """Normalized metadata extracted from an LLM request/response cycle."""

    model: str | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    cached_tokens: int | None = None
    finish_reason: str | None = None
    tool_calls: list[ParsedToolCall] = field(default_factory=list)
    output_payload: dict[str, Any] | None = None
    error_message: str | None = None


class SseStreamParser(ABC):
    """Incremental SSE chunk parser that never buffers the upstream HTTP stream."""

    def __init__(self, initial_model: str | None = None) -> None:
        self.buffer = ""
        self.model = initial_model
        self.first_token_seen = False
        self.input_tokens: int | None = None
        self.output_tokens: int | None = None
        self.cached_tokens: int | None = None
        self.finish_reason: str | None = None
        self.error_message: str | None = None

    def feed_bytes(self, chunk: bytes) -> bool:
        """Feed raw upstream bytes; returns True if the first token arrived in this chunk."""
        text = chunk.decode("utf-8", errors="replace")
        self.buffer += text
        just_saw_first = False
        while "\n" in self.buffer:
            line, self.buffer = self.buffer.split("\n", 1)
            if self._process_line(line.rstrip("\r")):
                just_saw_first = True
        return just_saw_first

    def finalize_tail(self) -> None:
        """Process any trailing line without newline once the stream finishes."""
        if self.buffer:
            self._process_line(self.buffer.rstrip("\r"))
            self.buffer = ""

    @abstractmethod
    def _process_line(self, line: str) -> bool:
        """Process a single SSE line; return True if this event marks first token."""

    @abstractmethod
    def to_result(self) -> ParsedLLMResult:
        """Return aggregated result after stream completion."""


class ProviderAdapter(ABC):
    """Extensible provider adapter interface for LLM proxy instrumentation."""

    provider_name: str

    @abstractmethod
    def extract_request_metadata(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Extract model, stream flag, and tool definitions from request JSON."""

    @abstractmethod
    def build_upstream_headers(self, incoming_headers: dict[str, str]) -> dict[str, str]:
        """Filter hop-by-hop and AgentXray headers while preserving provider auth."""

    @abstractmethod
    def parse_response_payload(self, payload: dict[str, Any]) -> ParsedLLMResult:
        """Parse a non-streaming JSON response payload."""

    @abstractmethod
    def create_stream_parser(self, initial_model: str | None = None) -> SseStreamParser:
        """Create a stateful SSE stream parser for this provider."""
