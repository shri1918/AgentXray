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
  ok: "border-[#1b274a]/30 bg-[#fbf6ec]",
  running: "border-[#f38c2b] bg-[#fff4e5] animate-pulse",
  error: "border-rose-600 bg-rose-50",
  cancelled: "border-[#1b274a]/20 bg-[#dfd0b1]",
};

function SpanNodeCard({ data }: NodeProps<Node<SpanFlowData>>) {
  const ring = STATUS_RING[data.status] ?? "border-[#1b274a]/25 bg-[#fbf6ec]";
  return (
    <div
      className={`min-w-[200px] max-w-[240px] rounded-xl border-2 px-3 py-2.5 shadow-sm transition ${ring} ${
        data.selected ? "ring-2 ring-[#f38c2b]" : ""
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2.5 !w-2.5 !border-[#1b274a] !bg-[#f38c2b]"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="rounded bg-[#1b274a] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#f38c2b]">
          {data.spanType}
        </span>
        <span className="font-mono text-[10px] font-semibold text-[#1b274a]/70">
          {data.durationMs !== null ? `${data.durationMs.toFixed(1)} ms` : data.status}
        </span>
      </div>
      <div className="mt-1.5 truncate text-xs font-bold text-[#1b274a]">
        {data.label}
      </div>
      {(data.provider || data.model) && (
        <div className="mt-1 truncate font-mono text-[10px] text-[#1b274a]/70">
          {[data.provider, data.model].filter(Boolean).join(" · ")}
        </div>
      )}
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2.5 !w-2.5 !border-[#1b274a] !bg-[#f38c2b]"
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
    style: { stroke: "#f38c2b", strokeWidth: 2 },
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
      <div className="flex h-[420px] items-center justify-center rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] text-xs font-medium text-[#1b274a]/70">
        No execution spans recorded for this trace yet.
      </div>
    );
  }

  return (
    <div className="h-[460px] w-full overflow-hidden rounded-xl border border-[#1b274a]/20 bg-[#f5ebd8]">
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
        <Background color="#cbb894" gap={20} />
        <Controls className="!border-[#1b274a]/20 !bg-[#fbf6ec] !text-[#1b274a]" />
        <MiniMap
          nodeColor="#f38c2b"
          maskColor="rgba(27, 39, 74, 0.15)"
          className="!border-[#1b274a]/20 !bg-[#fbf6ec]"
        />
      </ReactFlow>
    </div>
  );
}
