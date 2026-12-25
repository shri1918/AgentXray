import type { Span } from "@/types/api";

export interface FilmSpan {
  id: string;
  name: string;
  type: string;
  status: string;
  depth: number;
  /** Milliseconds from the start of the run. */
  start: number;
  duration: number;
  ttft: number | null;
}

/** Lay recorded spans out on one clock, parents before children. */
export function toFilmSpans(spans: Span[]): FilmSpan[] {
  if (spans.length === 0) return [];

  const byId = new Map(spans.map((s) => [s.id, s]));
  const origin = Math.min(...spans.map((s) => Date.parse(s.started_at)));

  const depthOf = (span: Span): number => {
    const seen = new Set([span.id]);
    let depth = 0;
    let parent = span.parent_span_id ? byId.get(span.parent_span_id) : undefined;
    while (parent && !seen.has(parent.id)) {
      seen.add(parent.id);
      depth += 1;
      parent = parent.parent_span_id ? byId.get(parent.parent_span_id) : undefined;
    }
    return depth;
  };

  return spans
    .map((span) => ({
      id: span.id,
      name: span.name,
      type: span.span_type,
      status: span.status,
      depth: depthOf(span),
      start: Date.parse(span.started_at) - origin,
      duration: span.duration_ms ?? 0,
      ttft: span.ttft_ms,
    }))
    .sort((a, b) => a.start - b.start);
}

export function formatMs(ms: number): string {
  return `${Math.round(ms).toLocaleString("en-US")} ms`;
}

/** A round tick step that gives roughly `target` marks across the run. */
export function tickStep(total: number, target: number): number {
  const raw = total / target;
  const base = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].find((n) => n * base >= raw) ?? 10;
  return Math.max(1, step * base);
}
