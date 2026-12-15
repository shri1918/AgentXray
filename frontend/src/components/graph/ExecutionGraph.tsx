"use client";

import dagre from "@dagrejs/dagre";
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useMemo } from "react";
import type { GraphEdgeData, GraphNodeData } from "@/types/api";

interface SpanFlowData extends Record<string, unknown> {
  label: string;
  spanType: string;
  status: string;
  provider: string | null;
  model: string | null;
  durationMs: number | null;
  selected: boolean;
}

const STATUS_RING: Record<string, string> = {
  ok: "border-teal-500/50 bg-[#0C1D3A]",
  running: "border-amber-400/70 bg-[#14233F] animate-pulse",
  error: "border-rose-500/70 bg-rose-950/35",
  cancelled: "border-slate-600 bg-slate-900",
};

function SpanNodeCard({ data }: NodeProps<Node<SpanFlowData>>) {
  const ring = STATUS_RING[data.status] ?? "border-slate-700 bg-[#0A1730]";
  return (
    <div
      className={`min-w-[200px] max-w-[240px] rounded-lg border px-3 py-2.5 shadow-md transition ${ring} ${
        data.selected ? "ring-2 ring-teal-400" : ""
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-teal-400 !bg-[#060F20]"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="rounded bg-slate-900/90 px-1.5 py-0.5 font-mono text-[10px] uppercase text-teal-300">
          {data.spanType}
        </span>
        <span className="font-mono text-[10px] text-slate-400">
          {data.durationMs !== null ? `${data.durationMs.toFixed(1)} ms` : data.status}
        </span>
      </div>
      <div className="mt-1.5 truncate text-xs font-semibold text-slate-100">
        {data.label}
      </div>
      {(data.provider || data.model) && (
        <div className="mt-1 truncate font-mono text-[10px] text-slate-400">
          {[data.provider, data.model].filter(Boolean).join(" · ")}
        </div>
      )}
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-teal-400 !bg-[#060F20]"
      />
    </div>
  );
}

const nodeTypes = { spanNode: SpanNodeCard };

function computeDagreLayout(
  rawNodes: GraphNodeData[],
  rawEdges: GraphEdgeData[],
  selectedSpanId: string | null,
): { nodes: Node<SpanFlowData>[]; edges: Edge[] } {
  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: "TB", nodesep: 48, ranksep: 64 });

  for (const n of rawNodes) {
    graph.setNode(n.id, { width: 220, height: 84 });
  }
  for (const e of rawEdges) {
    graph.setEdge(e.source, e.target);
  }
  dagre.layout(graph);

  const nodes: Node<SpanFlowData>[] = rawNodes.map((n) => {
    const pos = graph.node(n.id) ?? { x: 0, y: 0 };
    return {
      id: n.id,
      type: "spanNode",
      position: { x: pos.x - 110, y: pos.y - 42 },
      data: {
        label: n.label,
        spanType: n.span_type,
        status: n.status,
        provider: n.provider,
        model: n.model,
        durationMs: n.duration_ms,
        selected: Boolean(n.span_id && n.span_id === selectedSpanId),
      },
    };
  });

  const edges: Edge[] = rawEdges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    animated: rawNodes.some((n) => n.id === e.target && n.status === "running"),
    style: { stroke: "#14b8a6", strokeWidth: 1.5 },
  }));

  return { nodes, edges };
}

export function ExecutionGraph({
  graph,
  selectedSpanId,
  onSelectSpan,
}: {
  graph: { nodes: GraphNodeData[]; edges: GraphEdgeData[] };
  selectedSpanId: string | null;
  onSelectSpan: (spanId: string | null) => void;
}) {
  const { nodes, edges } = useMemo(
    () => computeDagreLayout(graph.nodes, graph.edges, selectedSpanId),
    [graph.nodes, graph.edges, selectedSpanId],
  );

  if (graph.nodes.length === 0) {
    return (
      <div className="flex h-[420px] items-center justify-center rounded-lg border border-slate-800 bg-[#081327] text-xs text-slate-400">
        No execution spans recorded for this trace yet.
      </div>
    );
  }

  return (
    <div className="h-[460px] w-full overflow-hidden rounded-lg border border-slate-800 bg-[#071124]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        onNodeClick={(_event, node) => {
          const match = graph.nodes.find((item) => item.id === node.id);
          onSelectSpan(match?.span_id ?? null);
        }}
      >
        <Background color="#1e293b" gap={20} />
        <Controls className="!border-slate-700 !bg-[#0A1730] !text-slate-200" />
        <MiniMap
          nodeColor="#14b8a6"
          maskColor="rgba(6, 15, 32, 0.7)"
          className="!border-slate-700 !bg-[#081327]"
        />
      </ReactFlow>
    </div>
  );
}
