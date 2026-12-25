"use client";

import dagre from "@dagrejs/dagre";
import {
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
import { formatMs } from "@/components/run/runSpans";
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

const STATUS_DOT: Record<string, string> = {
  ok: "bg-good",
  running: "bg-examined live",
  error: "bg-bad",
};

function SpanNodeCard({ data }: NodeProps<Node<SpanFlowData>>) {
  const detail = [data.provider, data.model].filter(Boolean).join(" ");
  return (
    <div
      className={`flex h-[76px] w-[220px] flex-col justify-center rounded-lg border bg-card px-3 transition-colors ${
        data.selected
          ? "border-examined ring-1 ring-examined"
          : data.status === "error"
            ? "border-bad"
            : "border-line-strong hover:border-fg-3"
      }`}
    >
      <Handle type="target" position={Position.Top} className="!size-1.5 !min-w-0 !border-0 !bg-fg-3" />
      <div className="flex items-center gap-2 text-[13px]">
        <span className={`size-1.5 shrink-0 rounded-full ${STATUS_DOT[data.status] ?? "bg-fg-3"}`} />
        <span className="truncate font-medium text-fg">{data.label}</span>
      </div>
      <div className="mt-1 flex justify-between gap-2 text-xs text-fg-3">
        <span className="truncate font-mono">{data.spanType}</span>
        <span className="shrink-0 tabular-nums text-fg-2">
          {data.durationMs !== null ? formatMs(data.durationMs) : data.status}
        </span>
      </div>
      {detail && !data.label.includes(data.model ?? detail) && (
        <div className="mt-0.5 truncate text-xs text-fg-3">{detail}</div>
      )}
      <Handle type="source" position={Position.Bottom} className="!size-1.5 !min-w-0 !border-0 !bg-fg-3" />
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
  graph.setGraph({ rankdir: "TB", nodesep: 32, ranksep: 48 });

  for (const n of rawNodes) {
    graph.setNode(n.id, { width: 220, height: 76 });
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
      width: 220,
      height: 76,
      position: { x: pos.x - 110, y: pos.y - 38 },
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
    style: { stroke: "var(--fg-3)", strokeWidth: 1 },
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
      <div className="flex h-[440px] items-center justify-center px-6 text-center text-sm text-fg-2">
        No execution spans recorded for this trace yet
      </div>
    );
  }

  return (
    <div className="h-[440px] w-full bg-sunken 2xl:h-full 2xl:min-h-[440px]">
      <ReactFlow
        key={graph.nodes[0].id}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.12, maxZoom: 1 }}
        minZoom={0.2}
        onNodeClick={(_event, node) => {
          const match = graph.nodes.find((item) => item.id === node.id);
          onSelectSpan(match?.span_id ?? null);
        }}
      >
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          style={{ width: 136, height: 88 }}
          nodeColor={(node) => (node.data.selected ? "#f38c2b" : "#b9bcc4")}
          nodeBorderRadius={12}
          maskColor="rgb(23 25 30 / 0.06)"
          className="hidden overflow-hidden rounded-lg border border-line sm:block"
        />
      </ReactFlow>
    </div>
  );
}
