"use client";

import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ExecutionGraph } from "@/components/graph/ExecutionGraph";
import { SpanInspector } from "@/components/inspector/SpanInspector";
import { AppShell, PageHeader } from "@/components/layout/AppShell";
import { StatusBadge, traceVariant } from "@/components/layout/StatusBadge";
import { RunFilm } from "@/components/run/RunFilm";
import { RunFlow } from "@/components/run/RunFlow";
import { formatMs, toFilmSpans } from "@/components/run/runSpans";
import { toRunSteps } from "@/components/run/runSteps";
import { Segmented } from "@/components/ui/Segmented";
import { useProjectSocket } from "@/hooks/useProjectSocket";
import { apiClient } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

const VIEWS = [
  ["flow", "Flow"],
  ["timeline", "Timeline"],
] as const;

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

  const [view, setView] = useState<"flow" | "timeline">("flow");

  // A run belongs to one project, so switching project lets go of it.
  const [runProjectId, setRunProjectId] = useState(selectedProjectId);
  if (runProjectId !== selectedProjectId) {
    setRunProjectId(selectedProjectId);
    if (runProjectId) {
      setActiveTraceId(null);
      setSelectedSpanId(null);
    }
  }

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

  const filmSpans = useMemo(() => toFilmSpans(traceDetail?.spans ?? []), [traceDetail]);

  const runSteps = useMemo(
    () => (traceDetail ? toRunSteps(traceDetail.spans, traceDetail.trace) : []),
    [traceDetail],
  );

  return (
    <AppShell>
      <PageHeader title="Traces" detail="Every run in this project, newest first">
        <StatusBadge
          variant={
            wsStatus === "connected" ? "ok" : wsStatus === "connecting" ? "loading" : "neutral"
          }
        >
          {wsStatus === "connected" ? "Updating live" : `Live updates ${wsStatus}`}
        </StatusBadge>
      </PageHeader>

      {!selectedProjectId ? (
        <div className="panel px-5 py-12 text-sm text-fg-2">
          Select or create a project to see its traces
        </div>
      ) : (
        <div className="panel grid gap-px bg-line! xl:grid-cols-12">
          <section
            aria-label="Trace list"
            className="relative flex min-w-0 flex-col bg-card xl:col-span-3"
          >
            <div className="grid grid-cols-2 gap-2 border-b border-line p-4">
              <div className="relative col-span-2">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-fg-3"
                  strokeWidth={1.5}
                />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search"
                  aria-label="Search traces by name or model"
                  className="field pl-9!"
                />
              </div>
              <select
                aria-label="Provider"
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                className="field"
              >
                <option value="">Provider</option>
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
                <option value="gemini">Gemini</option>
                <option value="ollama">Ollama</option>
                <option value="vllm">vLLM</option>
              </select>
              <select
                aria-label="Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="field"
              >
                <option value="">Status</option>
                <option value="ok">OK</option>
                <option value="running">Running</option>
                <option value="error">Error</option>
              </select>
              <input
                type="number"
                min={0}
                value={minLatency}
                onChange={(e) => setMinLatency(e.target.value)}
                placeholder="Slower than, in ms"
                aria-label="Slower than, in milliseconds"
                className="field col-span-2"
              />
            </div>

            <p className="px-5 pb-2 pt-4 text-[13px] tabular-nums text-fg-3">
              {listLoading
                ? "Loading"
                : `${(traceList?.total ?? 0).toLocaleString("en-US")} traces`}
            </p>
            {listError && <p className="px-5 py-4 text-sm text-bad">Could not load traces</p>}
            {traceList && traceList.items.length === 0 && (
              <p className="px-5 py-4 text-sm text-fg-2">No traces match these filters</p>
            )}

            <div className="max-h-80 overflow-y-auto xl:max-h-none xl:min-h-0 xl:flex-1 xl:basis-0">
              {traceList?.items.map((trace) => {
                const active = activeTraceId === trace.id;
                return (
                  <button
                    key={trace.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setActiveTraceId(trace.id);
                      setSelectedSpanId(null);
                    }}
                    className={`block w-full border-t border-line px-5 py-3 text-left transition-colors focus-visible:-outline-offset-2 ${
                      active ? "bg-raised" : "hover:bg-sunken"
                    }`}
                  >
                    <span className="flex items-center justify-between gap-3 text-sm">
                      <span className="truncate">{trace.name}</span>
                      <span className="shrink-0 tabular-nums text-fg-2">
                        {trace.duration_ms !== null ? formatMs(trace.duration_ms) : "Running"}
                      </span>
                    </span>
                    <span className="mt-1 flex items-center justify-between gap-3 text-[13px] text-fg-3">
                      <span className="truncate">
                        {[trace.provider, trace.model].filter(Boolean).join(" ") || "custom"}
                      </span>
                      <StatusBadge variant={traceVariant(trace.status)}>{trace.status}</StatusBadge>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="min-w-0 bg-card xl:col-span-9">
            {traceDetail ? (
              <>
                <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
                  <h2 className="truncate text-base font-medium">{traceDetail.trace.name}</h2>
                  <Segmented label="Run view" options={VIEWS} value={view} onChange={setView} />
                </div>
                {view === "flow" ? (
                  <>
                    <section aria-label="Run flow">
                      <RunFlow
                        key={traceDetail.trace.id}
                        steps={runSteps}
                        name={traceDetail.spans.find((s) => s.span_type === "trace_root")?.name ?? traceDetail.trace.name}
                        selectedId={selectedSpanId}
                        onSelect={setSelectedSpanId}
                      />
                    </section>
                    <section aria-label="Step details" className="border-t border-line">
                      <SpanInspector span={selectedSpan} />
                    </section>
                  </>
                ) : (
                  <>
                    {filmSpans.length > 0 && (
                      <section aria-label="Run timeline" className="film">
                        <RunFilm
                          spans={filmSpans}
                          selectedId={selectedSpan?.id ?? null}
                          onSelect={setSelectedSpanId}
                        />
                      </section>
                    )}
                    <div className="grid gap-px border-t border-line bg-line 2xl:grid-cols-12">
                      <section aria-label="Execution graph" className="min-w-0 bg-card 2xl:col-span-7">
                        <ExecutionGraph
                          graph={traceDetail.graph}
                          selectedSpanId={selectedSpan?.id ?? null}
                          onSelectSpan={setSelectedSpanId}
                        />
                      </section>
                      <section aria-label="Step details" className="min-w-0 bg-card 2xl:col-span-5">
                        <SpanInspector span={selectedSpan} />
                      </section>
                    </div>
                  </>
                )}
              </>
            ) : (
              <div className="flex min-h-[480px] items-center justify-center px-6 text-center text-sm text-fg-2">
                Select a trace to see its timeline, graph and steps
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function TracesPage() {
  return (
    <Suspense
      fallback={
        <div className="desk flex min-h-screen items-center justify-center text-sm text-fg-2">
          Loading traces
        </div>
      }
    >
      <TracesContent />
    </Suspense>
  );
}
