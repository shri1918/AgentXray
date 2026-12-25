import { describe, expect, it } from "vitest";
import { kindOf, toRunSteps } from "@/components/run/runSteps";
import type { Span } from "@/types/api";

const span = (over: Partial<Span>): Span => ({
  id: "s", trace_id: "t", parent_span_id: null, span_type: "custom_span", name: "step", status: "ok",
  provider: null, model: null, started_at: "2026-12-25T10:00:00Z", ended_at: null, duration_ms: 10, ttft_ms: null,
  tokens_per_second: null, input_tokens: null, output_tokens: null, cached_tokens: null, input_json: null,
  output_json: null, metadata_json: null, error_message: null, ...over,
});
const ok = { status: "ok", duration_ms: 100 };

describe("toRunSteps", () => {
  const model = span({
    id: "m", span_type: "llm_request", name: "ollama:llama", model: "llama", started_at: "2026-12-25T10:00:02Z",
    duration_ms: 100, ttft_ms: 60,
    input_json: { messages: [{ role: "system", content: "Be brief" }, { role: "user", content: "Refund?" }] },
    output_json: { content: "Yes", tool_calls: [] },
  });

  it("orders steps by start time between request and response, without the root", () => {
    const search = span({ id: "a", span_type: "retrieval_completed", started_at: "2026-12-25T10:00:01Z" });
    const steps = toRunSteps([model, search, span({ id: "r", span_type: "trace_root" })], ok);
    expect(steps.map((s) => s.key)).toEqual(["request", "a", "m", "response"]);
  });

  it("reads the question and answer from the model call", () => {
    const steps = toRunSteps([model], ok);
    expect(steps[0].input).toBe("Refund?");
    expect(steps[1]).toMatchObject({ kind: "model", input: "Refund?", output: "Yes", wait: 0.6 });
    expect(steps[2].output).toBe("Yes");
  });

  it("describes tool requests in both recorded shapes", () => {
    const flat = span({ span_type: "llm_request", output_json: { tool_calls: [{ name: "find", arguments: { id: 1 } }] } });
    const nested = span({ span_type: "llm_request", output_json: { content: null, tool_calls: [{ function: { name: "find", arguments: '{"id":1}' } }] } });
    expect(toRunSteps([flat], ok)[1].output).toBe("Asked to run find(id: 1)");
    expect(toRunSteps([nested], ok)[1].output).toBe('Asked to run find({"id":1})');
  });

  it("carries the error to the end of a failed run", () => {
    const steps = toRunSteps([span({ status: "error", error_message: "No order" })], { status: "error", duration_ms: 5 });
    expect(steps.at(-1)).toMatchObject({ name: "Failed", output: "No order" });
  });

  it("handles a run with no steps and missing data", () => {
    expect(toRunSteps([], { status: "running", duration_ms: null }).map((s) => s.kind)).toEqual(["request", "response"]);
    expect(toRunSteps([span({})], ok)[1].output).toBe("Output not recorded");
  });

  it("shows a lone query or answer without its key, and keeps other keys", () => {
    const steps = toRunSteps([span({ input_json: { query: "Refund?" }, output_json: { order_id: "A1" } })], ok);
    expect(steps[1]).toMatchObject({ input: "Refund?", output: "order_id: A1" });
  });

  it("lets a step answer only after the calls it made", () => {
    const at = (s: number) => `2026-12-25T10:00:0${s}Z`;
    const steps = toRunSteps([
      span({ id: "agent", name: "agent", started_at: at(0), duration_ms: 5000, output_json: { ok: true } }),
      span({ id: "tool", name: "tool", parent_span_id: "agent", started_at: at(1), duration_ms: 3000 }),
      span({ id: "db", name: "db", parent_span_id: "tool", started_at: at(2), duration_ms: 1000 }),
      span({ id: "later", name: "later", started_at: at(6) }),
    ], ok);
    expect(steps.map((s) => s.key)).toEqual(["request", "agent", "tool", "db", "tool:return", "agent:return", "later", "response"]);
    expect(steps[1]).toMatchObject({ part: "call", output: "Waiting for tool" });
    expect(steps[5]).toMatchObject({ part: "return", output: "ok: true" });
  });

  it("keeps a step whole when what it triggered ran after it ended", () => {
    const steps = toRunSteps([
      span({ id: "m", duration_ms: 100 }),
      span({ id: "t", parent_span_id: "m", started_at: "2026-12-25T10:00:01Z" }),
    ], ok);
    expect(steps.map((s) => s.part)).toEqual(["whole", "whole", "whole", "whole"]);
  });

  it("recognises parsing steps by name", () => {
    expect(kindOf({ span_type: "custom_span", name: "parse_invoice" })).toBe("parse");
    expect(kindOf({ span_type: "custom_span", name: "send" })).toBe("work");
  });
});
