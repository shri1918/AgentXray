import { formatMs } from "@/components/run/runSpans";
import type { Span } from "@/types/api";

export type StepKind =
  | "request"
  | "model"
  | "search"
  | "database"
  | "tool"
  | "parse"
  | "work"
  | "response";

export interface RunStep {
  key: string;
  /** The recorded span behind this step, if there is one. */
  spanId: string | null;
  kind: StepKind;
  /** A step that makes calls of its own is told in two parts, with those calls in between. */
  part: "whole" | "call" | "return";
  name: string;
  status: string;
  duration: number | null;
  /** Share of a model call spent waiting for the first token, 0..1. */
  wait: number;
  input: string;
  action: string;
  output: string;
  /** The recorded step that made this call, when it was not the app itself. */
  parentId: string | null;
  /** Milliseconds from the start of the run. */
  start: number;
  tokensIn: number;
  tokensOut: number;
  /** What the machine shows inside: documents found, or fields returned. */
  rows: string[];
  /** Number of matches when a search recorded only a count. */
  hits: number;
}

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export function kindOf(span: Pick<Span, "span_type" | "name">): StepKind {
  const type = span.span_type.toLowerCase();
  const name = span.name.toLowerCase();
  if (type.startsWith("llm")) return "model";
  if (type.includes("database")) return "database";
  if (type.includes("retrieval")) return "search";
  if (type.includes("tool")) return "tool";
  if (/pars|json|extract|split|decode/.test(`${type} ${name}`)) return "parse";
  return "work";
}

/** Any recorded value as short readable text. */
export function plain(value: unknown): string {
  if (value === null || value === undefined) return "none";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(plain).join(", ");
  if (isObject(value)) {
    return Object.entries(value)
      .map(([k, v]) => `${k}: ${plain(v)}`)
      .join("\n");
  }
  return String(value);
}

/** Message content is a string, or a list of parts in newer APIs. */
function messageText(content: unknown): string {
  if (Array.isArray(content)) {
    return content
      .map((part) => (isObject(part) && typeof part.text === "string" ? part.text : ""))
      .filter(Boolean)
      .join("\n");
  }
  return typeof content === "string" ? content : "";
}

const SPEAKS_FOR_ITSELF = new Set(["query", "question", "prompt", "answer", "content", "text"]);

/** Like `plain`, but `{ query: "…" }` reads as the query itself. */
function readable(value: unknown): string {
  if (isObject(value)) {
    const entries = Object.entries(value);
    if (entries.length === 1 && SPEAKS_FOR_ITSELF.has(entries[0][0])) return plain(entries[0][1]);
  }
  return plain(value);
}

function lastUserMessage(input: unknown): string {
  if (!isObject(input) || !Array.isArray(input.messages)) return "";
  const users = input.messages.filter((m): m is Json => isObject(m) && m.role === "user");
  return messageText(users.at(-1)?.content);
}

function toolRequests(output: unknown): string {
  if (!isObject(output) || !Array.isArray(output.tool_calls)) return "";
  return output.tool_calls
    .filter(isObject)
    .map((call) => {
      const fn = isObject(call.function) ? call.function : call;
      const args = isObject(fn.arguments)
        ? Object.entries(fn.arguments).map(([k, v]) => `${k}: ${plain(v)}`).join(", ")
        : plain(fn.arguments ?? "");
      return `Asked to run ${plain(fn.name)}(${args})`;
    })
    .join("\n");
}

function describeInput(span: Span): string {
  const input: unknown = span.input_json;
  if (input === null || input === undefined) return "Input not recorded";
  return lastUserMessage(input) || readable(input) || "Empty input";
}

function describeOutput(span: Span): string {
  if (span.error_message) return span.error_message;
  if (span.status === "error") return "Failed without an error message";
  const output: unknown = span.output_json;
  if (output === null || output === undefined) {
    return span.status === "running" ? "Still running" : "Output not recorded";
  }
  if (isObject(output)) {
    const said = [messageText(output.content), toolRequests(output)].filter(Boolean).join("\n");
    if (said) return said;
  }
  return readable(output) || "Empty output";
}

function describeAction(span: Span, kind: StepKind): string {
  const failed = span.status === "error";
  switch (kind) {
    case "model": {
      const model = span.model ?? "the model";
      if (failed) return `Called ${model}, but the call failed`;
      return span.ttft_ms !== null
        ? `${model} read the prompt for ${formatMs(span.ttft_ms)}, then wrote its reply`
        : `${model} read the prompt and wrote its reply`;
    }
    case "search":
      return failed ? "Searched, but the search failed" : "Searched for matching documents";
    case "database":
      return failed ? "Queried the database, but it failed" : "Looked up rows in the database";
    case "tool":
      return failed ? `Called ${span.name}, but it failed` : `Called ${span.name} and waited for its result`;
    case "parse":
      return failed ? "Tried to parse the data, but failed" : "Parsed the data into fields";
    default:
      return failed ? `Ran ${span.name}, but it failed` : `Ran ${span.name}`;
  }
}

function outputRows(span: Span, kind: StepKind): { rows: string[]; hits: number } {
  const output: unknown = span.output_json;
  if (!isObject(output) || kind === "model") return { rows: [], hits: 0 };
  if (kind === "search") {
    const list = Object.values(output).find((v): v is unknown[] => Array.isArray(v));
    if (list) return { rows: list.map((v) => plain(v).replace(/\n/g, ", ")), hits: list.length };
    if (typeof output.hits === "number") return { rows: [], hits: output.hits };
  }
  return {
    rows: Object.entries(output).map(([k, v]) => `${k}: ${plain(v).replace(/\n/g, ", ")}`),
    hits: 0,
  };
}

/** Split steps around the calls they made, so nothing answers before its own calls have. */
function nest(steps: RunStep[]): RunStep[] {
  const parentOf = new Map(steps.map((s) => [s.key, s.parentId]));
  const isUnder = (id: string | null, ancestor: string) => {
    const seen = new Set<string>();
    for (let at = id; at && !seen.has(at); at = parentOf.get(at) ?? null) {
      if (at === ancestor) return true;
      seen.add(at);
    }
    return false;
  };

  const story = [...steps];
  // Innermost first, so an outer return lands after the inner ones.
  for (const step of [...steps].reverse()) {
    const child = steps.find(
      (s) => s.parentId === step.key && s !== step && step.duration !== null && s.start < step.start + step.duration,
    );
    if (!child) continue;
    const at = story.indexOf(step);
    const last = story.findLastIndex((s, i) => i > at && isUnder(s.parentId, step.key));
    if (last < 0) continue;
    story.splice(last + 1, 0, {
      ...step,
      key: `${step.key}:return`,
      part: "return",
      tokensIn: 0,
      action: step.status === "error" ? step.action : `${step.name} returned its result`,
    });
    story[at] = {
      ...step,
      part: "call",
      status: "ok",
      tokensOut: 0,
      rows: [],
      hits: 0,
      action: `${step.name} started, and calls ${child.name}`,
      output: `Waiting for ${child.name}`,
    };
  }
  return story;
}

/**
 * The run as a story: the request, every recorded step in the order it started,
 * and the response. Root spans only wrap the run, so they become its two ends.
 */
export function toRunSteps(spans: Span[], trace: { status: string; duration_ms: number | null; error_message?: string | null }): RunStep[] {
  const ordered = [...spans].sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
  const root = ordered.find((s) => s.span_type === "trace_root");
  const inner = ordered.filter((s) => s.span_type !== "trace_root");
  const origin = ordered[0] ? Date.parse(ordered[0].started_at) : 0;
  const innerIds = new Set(inner.map((s) => s.id));
  const models = inner.filter((s) => kindOf(s) === "model");

  const steps = inner.map((span): RunStep => {
    const kind = kindOf(span);
    return {
      key: span.id,
      spanId: span.id,
      kind,
      part: "whole",
      name: kind === "model" && span.model ? span.model : span.name,
      status: span.status,
      duration: span.duration_ms,
      wait:
        span.ttft_ms !== null && span.duration_ms
          ? Math.min(0.9, span.ttft_ms / span.duration_ms)
          : 0.35,
      input: describeInput(span),
      action: describeAction(span, kind),
      output: describeOutput(span),
      parentId: span.parent_span_id && innerIds.has(span.parent_span_id) ? span.parent_span_id : null,
      start: Date.parse(span.started_at) - origin,
      tokensIn: span.input_tokens ?? 0,
      tokensOut: span.output_tokens ?? 0,
      ...outputRows(span, kind),
    };
  });

  const asked =
    (root?.input_json ? readable(root.input_json) : "") ||
    models.map((s) => lastUserMessage(s.input_json)).find(Boolean) ||
    (inner[0] ? describeInput(inner[0]) : "Request not recorded");
  const lastModel = models.at(-1);
  const failedStep = inner.find((s) => s.status === "error");
  const answered =
    trace.status === "error"
      ? trace.error_message || root?.error_message || (failedStep ? describeOutput(failedStep) : "The run failed")
      : trace.status === "running"
        ? "Still running"
        : root?.output_json
          ? readable(root.output_json)
          : lastModel
            ? describeOutput(lastModel)
            : inner.length
              ? describeOutput(inner[inner.length - 1])
              : "Response not recorded";

  const end = {
    spanId: root?.id ?? null,
    part: "whole" as const,
    wait: 0,
    parentId: null,
    start: 0,
    tokensIn: 0,
    tokensOut: 0,
    rows: [],
    hits: 0,
  };
  return [
    {
      ...end,
      key: "request",
      kind: "request",
      name: "Request",
      status: "ok",
      duration: null,
      input: asked,
      action: "The call entered the app",
      output: inner[0] ? `Passed to ${steps[0].name}` : "No steps recorded",
    },
    ...nest(steps),
    {
      ...end,
      key: "response",
      kind: "response",
      name: trace.status === "error" ? "Failed" : "Response",
      status: trace.status,
      duration: trace.duration_ms,
      input: asked,
      action:
        trace.status === "error"
          ? "The run stopped with an error"
          : trace.status === "running"
            ? "The run has not finished"
            : "The answer went back to the caller",
      output: answered,
    },
  ];
}
