"use client";

import { useQuery } from "@tanstack/react-query";
import { Radio, Search } from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ExecutionGraph } from "@/components/graph/ExecutionGraph";
import { SpanInspector } from "@/components/inspector/SpanInspector";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/layout/StatusBadge";
import { useProjectSocket } from "@/hooks/useProjectSocket";
import { apiClient } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

function TracesContent() {
  const searchParams = useSearchParams();
  const initialTraceId = searchParams.get("traceId");
  const selectedProjectId = useAuthStore((s) => s.selectedProjectId);

  const [search, setSearch] = useState("");
  const [providerFilter, setProviderFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [minLatency, setMinLatency] = useState("");
  const [activeTraceId, setActiveTraceId] = useState<string | null>(initialTraceId);
  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(null);

  const { status: wsStatus } = useProjectSocket(selectedProjectId);

  const {
    data: traceList,
    isLoading: listLoading,
    isError: listError,
  } = useQuery({
    queryKey: [
      "traces",
      selectedProjectId,
      search,
      providerFilter,
      statusFilter,
      minLatency,
    ],
    queryFn: () =>
      apiClient.listTraces(selectedProjectId!, {
        search: search || undefined,
        provider: providerFilter || undefined,
        status: statusFilter || undefined,
        min_latency_ms: minLatency ? Number(minLatency) : undefined,
        limit: 50,
      }),
    enabled: Boolean(selectedProjectId),
  });

  useEffect(() => {
    if (!activeTraceId && traceList?.items.length) {
      setActiveTraceId(traceList.items[0].id);
    }
  }, [traceList, activeTraceId]);

  const { data: traceDetail } = useQuery({
    queryKey: ["trace", selectedProjectId, activeTraceId],
    queryFn: () => apiClient.getTraceDetail(selectedProjectId!, activeTraceId!),
    enabled: Boolean(selectedProjectId && activeTraceId),
  });

  const selectedSpan = useMemo(
    () =>
      traceDetail?.spans.find((s) => s.id === selectedSpanId) ??
      traceDetail?.spans[0] ??
      null,
    [traceDetail, selectedSpanId],
  );

  return (
    <AppShell>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold text-[#1b274a]">
              Live Traces &amp; Execution Graph
            </h1>
            <p className="text-xs text-[#1b274a]/70">
              Real-time parent-child execution DAG and span inspector
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Radio
              className={`h-3.5 w-3.5 ${
                wsStatus === "connected" ? "text-[#f38c2b]" : "text-[#1b274a]/40"
              }`}
            />
            <StatusBadge
              variant={
                wsStatus === "connected"
                  ? "ok"
                  : wsStatus === "connecting"
                    ? "loading"
                    : "neutral"
              }
            >
              WebSocket: {wsStatus}
            </StatusBadge>
          </div>
        </div>

        <div className="grid gap-3 rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-3 sm:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#1b274a]/50" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search trace or model..."
              className="w-full rounded-lg border border-[#1b274a]/20 bg-white py-1.5 pl-8 pr-3 text-xs text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
            />
          </div>

          <select
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
            className="rounded-lg border border-[#1b274a]/20 bg-white px-2.5 py-1.5 text-xs text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
          >
            <option value="">All Providers</option>
            <option value="openai">OpenAI</option>
            <option value="anthropic">Anthropic</option>
            <option value="gemini">Gemini</option>
            <option value="ollama">Ollama</option>
            <option value="vllm">vLLM</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#1b274a]/20 bg-white px-2.5 py-1.5 text-xs text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="ok">OK</option>
            <option value="running">Running</option>
            <option value="error">Error</option>
          </select>

          <input
            type="number"
            min={0}
            value={minLatency}
            onChange={(e) => setMinLatency(e.target.value)}
            placeholder="Min latency (ms)"
            className="rounded-lg border border-[#1b274a]/20 bg-white px-2.5 py-1.5 text-xs text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
          />
        </div>

        {!selectedProjectId ? (
          <div className="rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-8 text-center text-xs text-[#1b274a]/70">
            Select or create a project to view live traces.
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="space-y-2 rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-3 lg:col-span-4">
              <div className="flex items-center justify-between text-xs font-bold text-[#1b274a]/80">
                <span>Traces ({traceList?.total ?? 0})</span>
              </div>

              {listLoading && (
                <div className="py-6 text-center text-xs text-[#1b274a]/60">
                  Loading traces...
                </div>
              )}
              {listError && (
                <div className="py-6 text-center text-xs text-rose-700">
                  Failed to load traces.
                </div>
              )}
              {traceList && traceList.items.length === 0 && (
                <div className="py-8 text-center text-xs text-[#1b274a]/60">
                  No traces match your filters.
                </div>
              )}

              <div className="max-h-[600px] space-y-1.5 overflow-y-auto pr-1">
                {traceList?.items.map((trace) => (
                  <button
                    key={trace.id}
                    type="button"
                    onClick={() => {
                      setActiveTraceId(trace.id);
                      setSelectedSpanId(null);
                    }}
                    className={`w-full rounded-lg border p-2.5 text-left transition ${
                      activeTraceId === trace.id
                        ? "border-[#f38c2b] bg-[#f38c2b]/15"
                        : "border-[#1b274a]/15 bg-[#f5ebd8]/70 hover:border-[#f38c2b]/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-[#1b274a]">
                        {trace.name}
                      </span>
                      <StatusBadge
                        variant={
                          trace.status === "ok"
                            ? "ok"
                            : trace.status === "error"
                              ? "degraded"
                              : "loading"
                        }
                      >
                        {trace.status}
                      </StatusBadge>
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[#1b274a]/70">
                      <span className="truncate">
                        {[trace.provider, trace.model].filter(Boolean).join(" · ") ||
                          "custom"}
                      </span>
                      <span>
                        {trace.duration_ms !== null
                          ? `${trace.duration_ms.toFixed(1)} ms`
                          : "—"}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4 lg:col-span-8">
              {traceDetail ? (
                <>
                  <ExecutionGraph
                    graph={traceDetail.graph}
                    selectedSpanId={selectedSpan?.id ?? null}
                    onSelectSpan={setSelectedSpanId}
                  />
                  <SpanInspector span={selectedSpan} />
                </>
              ) : (
                <div className="flex h-[460px] items-center justify-center rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] text-xs text-[#1b274a]/65">
                  Select a trace to render its execution graph and inspect spans.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function TracesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#e7d7ba] text-xs text-[#1b274a]">
          Loading trace workspace...
        </div>
      }
    >
      <TracesContent />
    </Suspense>
  );
}
