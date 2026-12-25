import { toRunSteps } from "@/components/run/runSteps";
import type { FilmSpan } from "@/components/run/runSpans";
import type { Span } from "@/types/api";

export interface SampleSpan extends FilmSpan {
  input: string;
  output: string;
}

/** The refund question from examples/rag-agent, as a sample run for the public pages. */
export const SAMPLE_RUN: SampleSpan[] = [
  { id: "a", name: "vector-search", type: "retrieval_completed", status: "ok", depth: 0, start: 0, duration: 188, ttft: null, input: 'query: "refund policy"', output: "8 documents" },
  { id: "b", name: "rerank_documents", type: "retrieval_completed", status: "ok", depth: 0, start: 194, duration: 58, ttft: null, input: "8 documents", output: "2 documents" },
  { id: "c", name: "gpt-4o-mini", type: "llm_request", status: "ok", depth: 0, start: 262, duration: 820, ttft: 310, input: '"Am I eligible for a refund?"', output: "calls order_lookup" },
  { id: "d", name: "order_lookup", type: "tool_call", status: "ok", depth: 1, start: 1092, duration: 1880, ttft: null, input: 'order_id: "ORD-101"', output: "eligible: true" },
  { id: "e", name: "postgres.orders", type: "database_query", status: "ok", depth: 2, start: 1142, duration: 1810, ttft: null, input: 'table: "orders"', output: "1 row" },
  { id: "f", name: "gpt-4o-mini", type: "llm_response", status: "ok", depth: 0, start: 2982, duration: 1150, ttft: 290, input: "order and 2 documents", output: '"Yes, it is inside the 30-day window"' },
];

const QUESTION = "Am I eligible for a refund?";
const ANSWER = "Yes. Order ORD-101 arrived 12 days ago, so it is inside the 30-day refund window.";
const ORIGIN = Date.parse("2026-01-01T00:00:00Z");

/** What the short labels above leave out: who called whom, and the full payloads. */
const DETAIL: Record<string, Partial<Span>> = {
  a: { input_json: { query: "refund policy" }, output_json: { hits: 8 } },
  b: { input_json: { documents: 8 }, output_json: { documents: ["Refund policy", "Return shipping"] } },
  c: {
    model: "gpt-4o-mini",
    input_tokens: 412,
    output_tokens: 18,
    input_json: { messages: [{ role: "user", content: QUESTION }] },
    output_json: { tool_calls: [{ name: "order_lookup", arguments: { order_id: "ORD-101" } }] },
  },
  d: { parent_span_id: "c", input_json: { order_id: "ORD-101" }, output_json: { eligible: true, delivered: "12 days ago" } },
  e: { parent_span_id: "d", input_json: { table: "orders", id: "ORD-101" }, output_json: { id: "ORD-101", item: "headphones", delivered: "12 days ago" } },
  f: {
    model: "gpt-4o-mini",
    input_tokens: 655,
    output_tokens: 24,
    input_json: { messages: [{ role: "user", content: QUESTION }] },
    output_json: { content: ANSWER },
  },
};

/** The same sample run, for the animated flow. */
export const SAMPLE_STEPS = toRunSteps(
  SAMPLE_RUN.map((s): Span => ({
    id: s.id,
    trace_id: "sample",
    parent_span_id: null,
    span_type: s.type,
    name: s.name,
    status: s.status,
    provider: null,
    model: null,
    started_at: new Date(ORIGIN + s.start).toISOString(),
    ended_at: null,
    duration_ms: s.duration,
    ttft_ms: s.ttft,
    tokens_per_second: null,
    input_tokens: null,
    output_tokens: null,
    cached_tokens: null,
    input_json: null,
    output_json: null,
    metadata_json: null,
    error_message: null,
    ...DETAIL[s.id],
  })),
  { status: "ok", duration_ms: Math.max(...SAMPLE_RUN.map((s) => s.start + s.duration)) },
);
