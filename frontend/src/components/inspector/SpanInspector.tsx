"use client";

import { useState } from "react";
import { StatusBadge, traceVariant } from "@/components/layout/StatusBadge";
import type { Span } from "@/types/api";

type InspectorTab = "overview" | "input" | "output" | "metadata" | "raw";

const TABS: Array<{ id: InspectorTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "input", label: "Input" },
  { id: "output", label: "Output" },
  { id: "metadata", label: "Metadata" },
  { id: "raw", label: "Raw JSON" },
];

const preciseMs = (ms: number) =>
  `${ms.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ms`;

export function SpanInspector({ span }: { span: Span | null }) {
  const [tab, setTab] = useState<InspectorTab>("overview");

  if (!span) {
    return (
      <div className="flex min-h-[320px] items-center justify-center p-6 text-center text-sm text-fg-2">
        Select a step to see its input, output, tokens and timing
      </div>
    );
  }

  const facts: Array<[string, string]> = [
    ["Provider", span.provider ?? "None"],
    ["Model", span.model ?? "None"],
    ["Duration", span.duration_ms !== null ? preciseMs(span.duration_ms) : "Not finished"],
    ["Time to first token", span.ttft_ms !== null ? preciseMs(span.ttft_ms) : "Not recorded"],
    ["Input tokens", span.input_tokens?.toLocaleString("en-US") ?? "Not recorded"],
    ["Output tokens", span.output_tokens?.toLocaleString("en-US") ?? "Not recorded"],
    ["Tokens per second", span.tokens_per_second !== null ? `${span.tokens_per_second}` : "Not recorded"],
    ["Started", new Date(span.started_at).toLocaleString()],
    ["Ended", span.ended_at ? new Date(span.ended_at).toLocaleString() : "Not finished"],
  ];

  const payload =
    tab === "input"
      ? (span.input_json ?? { info: "No input captured" })
      : tab === "output"
        ? (span.output_json ?? { info: "No output captured" })
        : tab === "metadata"
          ? (span.metadata_json ?? {})
          : span;

  return (
    <div className="flex min-w-0 flex-col">
      <div className="px-5 pb-3 pt-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="truncate text-base font-medium">{span.name}</h2>
          <StatusBadge variant={traceVariant(span.status)}>{span.status}</StatusBadge>
        </div>
        <p className="mt-1 truncate font-mono text-xs text-fg-3">
          {span.span_type} {span.id}
        </p>
      </div>

      <div className="flex gap-5 overflow-x-auto border-b border-line px-5">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`h-10 shrink-0 border-b text-sm transition-colors focus-visible:-outline-offset-2 ${
              tab === item.id
                ? "border-fg text-fg"
                : "border-transparent text-fg-2 hover:text-fg"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="px-5 py-2">
          {span.error_message && (
            <div className="my-3 rounded-lg bg-bad-wash px-4 py-3 text-sm text-bad">
              {span.error_message}
            </div>
          )}
          <dl className="text-sm">
            {facts.map(([term, value]) => (
              <div
                key={term}
                className="flex min-h-9 items-center justify-between gap-4 border-b border-line last:border-b-0"
              >
                <dt className="shrink-0 text-fg-2">{term}</dt>
                <dd className="truncate tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <pre className="max-h-[480px] overflow-auto p-5 font-mono text-[13px] leading-5">
          {JSON.stringify(payload, null, 2)}
        </pre>
      )}
    </div>
  );
}
