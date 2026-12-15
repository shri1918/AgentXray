"use client";

import { useState } from "react";
import { StatusBadge } from "@/components/layout/StatusBadge";
import type { Span } from "@/types/api";

type InspectorTab = "overview" | "input" | "output" | "metadata" | "raw";

const TABS: Array<{ id: InspectorTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "input", label: "Input" },
  { id: "output", label: "Output" },
  { id: "metadata", label: "Metadata" },
  { id: "raw", label: "Raw JSON" },
];

export function SpanInspector({ span }: { span: Span | null }) {
  const [tab, setTab] = useState<InspectorTab>("overview");

  if (!span) {
    return (
      <div className="flex h-full min-h-[320px] items-center justify-center rounded-lg border border-slate-800 bg-[#0A1730] p-6 text-center text-xs text-slate-400">
        Select a node in the execution graph to inspect inputs, outputs, token usage, and timing metadata.
      </div>
    );
  }

  const badgeVariant =
    span.status === "ok"
      ? "ok"
      : span.status === "error"
        ? "degraded"
        : span.status === "running"
          ? "loading"
          : "neutral";

  return (
    <div className="flex h-full flex-col rounded-lg border border-slate-800 bg-[#0A1730]">
      <div className="border-b border-slate-800 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="truncate text-sm font-semibold text-slate-100">
            {span.name}
          </div>
          <StatusBadge variant={badgeVariant}>{span.status}</StatusBadge>
        </div>
        <div className="mt-1 font-mono text-[11px] text-slate-400">
          {span.span_type} · {span.id}
        </div>
      </div>

      <div className="flex border-b border-slate-800 px-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`border-b-2 px-3 py-2 text-xs font-medium transition ${
              tab === item.id
                ? "border-teal-400 text-teal-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-4 text-xs">
        {tab === "overview" && (
          <div className="space-y-3">
            {span.error_message && (
              <div className="rounded border border-rose-500/40 bg-rose-950/30 p-3 text-rose-200">
                <div className="font-semibold">Error</div>
                <div className="mt-1 font-mono text-[11px]">{span.error_message}</div>
              </div>
            )}
            <dl className="grid grid-cols-2 gap-3 rounded-md border border-slate-800 bg-[#071124] p-3">
              <div>
                <dt className="text-slate-400">Provider</dt>
                <dd className="mt-0.5 font-mono text-slate-100">{span.provider ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Model</dt>
                <dd className="mt-0.5 font-mono text-slate-100">{span.model ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Duration</dt>
                <dd className="mt-0.5 font-mono text-slate-100">
                  {span.duration_ms !== null ? `${span.duration_ms.toFixed(2)} ms` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">TTFT</dt>
                <dd className="mt-0.5 font-mono text-slate-100">
                  {span.ttft_ms !== null ? `${span.ttft_ms.toFixed(2)} ms` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Input / Output Tokens</dt>
                <dd className="mt-0.5 font-mono text-slate-100">
                  {span.input_tokens ?? "—"} / {span.output_tokens ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Tokens / sec</dt>
                <dd className="mt-0.5 font-mono text-slate-100">
                  {span.tokens_per_second !== null ? `${span.tokens_per_second}` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Started</dt>
                <dd className="mt-0.5 font-mono text-[11px] text-slate-300">
                  {new Date(span.started_at).toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Ended</dt>
                <dd className="mt-0.5 font-mono text-[11px] text-slate-300">
                  {span.ended_at ? new Date(span.ended_at).toLocaleString() : "—"}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {tab === "input" && (
          <pre className="overflow-auto rounded-md border border-slate-800 bg-[#060F20] p-3 font-mono text-[11px] text-slate-200">
            {JSON.stringify(span.input_json ?? { info: "No input captured" }, null, 2)}
          </pre>
        )}

        {tab === "output" && (
          <pre className="overflow-auto rounded-md border border-slate-800 bg-[#060F20] p-3 font-mono text-[11px] text-slate-200">
            {JSON.stringify(span.output_json ?? { info: "No output captured" }, null, 2)}
          </pre>
        )}

        {tab === "metadata" && (
          <pre className="overflow-auto rounded-md border border-slate-800 bg-[#060F20] p-3 font-mono text-[11px] text-slate-200">
            {JSON.stringify(span.metadata_json ?? {}, null, 2)}
          </pre>
        )}

        {tab === "raw" && (
          <pre className="overflow-auto rounded-md border border-slate-800 bg-[#060F20] p-3 font-mono text-[11px] text-slate-200">
            {JSON.stringify(span, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
