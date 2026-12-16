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
      <div className="flex h-full min-h-[320px] items-center justify-center rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-6 text-center text-xs text-[#1b274a]/70">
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
    <div className="flex h-full flex-col rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] shadow-sm">
      <div className="border-b border-[#1b274a]/15 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="truncate text-sm font-bold text-[#1b274a]">
            {span.name}
          </div>
          <StatusBadge variant={badgeVariant}>{span.status}</StatusBadge>
        </div>
        <div className="mt-1 font-mono text-[11px] text-[#1b274a]/65">
          {span.span_type} · {span.id}
        </div>
      </div>

      <div className="flex border-b border-[#1b274a]/15 px-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`border-b-2 px-3 py-2 text-xs font-semibold transition ${
              tab === item.id
                ? "border-[#f38c2b] text-[#1b274a]"
                : "border-transparent text-[#1b274a]/60 hover:text-[#1b274a]"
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
              <div className="rounded-lg border border-rose-600/30 bg-rose-50 p-3 text-rose-900">
                <div className="font-semibold">Error</div>
                <div className="mt-1 font-mono text-[11px]">{span.error_message}</div>
              </div>
            )}
            <dl className="grid grid-cols-2 gap-3 rounded-lg border border-[#1b274a]/15 bg-[#f5ebd8] p-3">
              <div>
                <dt className="text-[#1b274a]/65">Provider</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#1b274a]">{span.provider ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-[#1b274a]/65">Model</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#1b274a]">{span.model ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-[#1b274a]/65">Duration</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#1b274a]">
                  {span.duration_ms !== null ? `${span.duration_ms.toFixed(2)} ms` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#1b274a]/65">TTFT</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#1b274a]">
                  {span.ttft_ms !== null ? `${span.ttft_ms.toFixed(2)} ms` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#1b274a]/65">Input / Output Tokens</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#1b274a]">
                  {span.input_tokens ?? "—"} / {span.output_tokens ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#1b274a]/65">Tokens / sec</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#1b274a]">
                  {span.tokens_per_second !== null ? `${span.tokens_per_second}` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[#1b274a]/65">Started</dt>
                <dd className="mt-0.5 font-mono text-[11px] text-[#1b274a]/80">
                  {new Date(span.started_at).toLocaleString()}
                </dd>
              </div>
              <div>
                <dt className="text-[#1b274a]/65">Ended</dt>
                <dd className="mt-0.5 font-mono text-[11px] text-[#1b274a]/80">
                  {span.ended_at ? new Date(span.ended_at).toLocaleString() : "—"}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {tab === "input" && (
          <pre className="overflow-auto rounded-lg bg-[#1b274a] p-3 font-mono text-[11px] text-[#f5ebd8]">
            {JSON.stringify(span.input_json ?? { info: "No input captured" }, null, 2)}
          </pre>
        )}

        {tab === "output" && (
          <pre className="overflow-auto rounded-lg bg-[#1b274a] p-3 font-mono text-[11px] text-[#f5ebd8]">
            {JSON.stringify(span.output_json ?? { info: "No output captured" }, null, 2)}
          </pre>
        )}

        {tab === "metadata" && (
          <pre className="overflow-auto rounded-lg bg-[#1b274a] p-3 font-mono text-[11px] text-[#f5ebd8]">
            {JSON.stringify(span.metadata_json ?? {}, null, 2)}
          </pre>
        )}

        {tab === "raw" && (
          <pre className="overflow-auto rounded-lg bg-[#1b274a] p-3 font-mono text-[11px] text-[#f5ebd8]">
            {JSON.stringify(span, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
