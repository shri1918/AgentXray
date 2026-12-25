"use client";

import { useMemo, useRef, useState, type PointerEvent } from "react";
import { formatMs, tickStep, type FilmSpan } from "@/components/run/runSpans";

/** Stable pseudo-random value in 0..1, so server and client draw the same film. */
function noise(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const LEVELS = 5;
const LINES_PER_RUN = 380;

/**
 * Exposure strokes for one span, grouped into a few opacity levels so a bar is
 * five paths instead of hundreds of elements. Before the first token there is
 * only a faint trace, because nothing is coming back yet.
 */
function exposure(span: FilmSpan, total: number, seed: number): string[] {
  const count = Math.max(2, Math.round((span.duration / total) * LINES_PER_RUN));
  const model = span.type.startsWith("llm");
  const paths = Array.from({ length: LEVELS }, () => "");
  for (let i = 0; i < count; i += 1) {
    const at = i / count;
    const n = noise(seed * 1000 + i);
    const slow = noise(seed * 77 + Math.floor(i / 7));
    let level = Math.floor((n * 0.55 + slow * 0.45) * LEVELS);
    if (model && span.ttft !== null && at < span.ttft / span.duration) {
      level = 0;
    }
    paths[Math.min(LEVELS - 1, level)] += `M${((at + 0.5 / count) * 100).toFixed(2)} 0V10`;
  }
  return paths;
}

function Bar({
  span,
  total,
  seed,
  selected,
}: {
  span: FilmSpan;
  total: number;
  seed: number;
  selected: boolean;
}) {
  const paths = useMemo(() => exposure(span, total, seed), [span, total, seed]);
  const color = selected
    ? "text-examined"
    : span.status === "error"
      ? "text-bad"
      : "text-exposure";

  return (
    <span
      className={`absolute inset-y-1.5 min-w-1 overflow-hidden rounded-[3px] transition-colors ${color}`}
      style={{
        left: `${(span.start / total) * 100}%`,
        width: `${(span.duration / total) * 100}%`,
      }}
    >
      <span className="absolute inset-0 bg-current opacity-[0.14]" />
      <svg
        aria-hidden="true"
        viewBox="0 0 100 10"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full"
      >
        {paths.map((d, level) => (
          <path
            key={level}
            d={d}
            stroke="currentColor"
            strokeWidth="1.5"
            strokeOpacity={0.12 + level * 0.21}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {span.status === "running" && (
        <span className="live absolute inset-y-0 right-0 w-0.5 bg-examined" />
      )}
    </span>
  );
}

/**
 * One run as an X-ray film: every step exposed along a shared millisecond ruler.
 * The selected step is the only thing in orange.
 */
export function RunFilm({
  spans,
  selectedId,
  onSelect,
  rowHeight = 40,
  className = "",
}: {
  spans: FilmSpan[];
  selectedId: string | null;
  /** Leave out for a film that is only looked at. */
  onSelect?: (id: string) => void;
  rowHeight?: number;
  className?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<number | null>(null);

  const total = Math.max(1, ...spans.map((s) => s.start + s.duration));
  const step = tickStep(total, 8);
  const minor = step / 10;
  const majors = Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step);
  const minorPath = Array.from(
    { length: Math.floor(total / minor) + 1 },
    (_, i) => `M${(((i * minor) / total) * 100).toFixed(3)} ${i % 5 === 0 ? 2 : 6}V10`,
  ).join("");

  const handleMove = (e: PointerEvent) => {
    const box = track.current?.getBoundingClientRect();
    if (!box) return;
    const at = (e.clientX - box.left) / box.width;
    setCursor(at >= 0 && at <= 1 ? at : null);
  };

  const Row = onSelect ? "button" : "div";
  const columns = "grid grid-cols-[112px_minmax(0,1fr)] sm:grid-cols-[208px_minmax(0,1fr)]";

  return (
    <div
      className={`relative ${className}`}
      onPointerMove={onSelect ? handleMove : undefined}
      onPointerLeave={() => setCursor(null)}
    >
      <div className={`${columns} border-b border-line`}>
        <div className="flex items-end border-r border-line px-3 pb-2 text-xs text-fg-3 sm:px-5">
          {formatMs(total)}
        </div>
        <div className="pr-5">
          <div ref={track} className="relative h-10">
            {majors.map((ms, i) => (
              <span
                key={ms}
                className={`absolute top-2 -translate-x-1/2 whitespace-nowrap font-mono text-xs text-fg-3 first:translate-x-1 ${
                  i % 2 === 1 ? "hidden md:inline" : ""
                } ${ms / total > 0.96 ? "opacity-0" : ""} ${cursor !== null ? "opacity-40" : ""}`}
                style={{ left: `${(ms / total) * 100}%` }}
              >
                {ms.toLocaleString("en-US")}
              </span>
            ))}
            <svg
              aria-hidden="true"
              viewBox="0 0 100 10"
              preserveAspectRatio="none"
              className="absolute inset-x-0 bottom-0 h-2 w-full text-fg-3"
            >
              <path
                d={minorPath}
                stroke="currentColor"
                strokeWidth="1"
                strokeOpacity="0.7"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
        </div>
      </div>

      {spans.map((span, i) => {
        const selected = span.id === selectedId;
        return (
          <Row
            key={span.id}
            {...(onSelect
              ? {
                  type: "button" as const,
                  "aria-pressed": selected,
                  onClick: () => onSelect(span.id),
                }
              : {})}
            className={`${columns} w-full border-b border-line text-left transition-colors last:border-b-0 focus-visible:-outline-offset-2 ${
              selected ? "bg-examined-wash" : onSelect ? "hover:bg-raised/40" : ""
            }`}
            style={{ height: rowHeight }}
          >
            <span className="flex min-w-0 items-center border-r border-line px-3 sm:px-5">
              <span
                className={`truncate font-mono text-xs transition-colors sm:text-[13px] ${
                  selected ? "text-examined-text" : "text-fg-2"
                }`}
                style={{ paddingLeft: Math.min(span.depth, 4) * 12 }}
              >
                {span.name}
              </span>
            </span>
            <span className="block pr-5">
              <span className="relative block h-full">
                <Bar span={span} total={total} seed={i + 1} selected={selected} />
              </span>
            </span>
          </Row>
        );
      })}

      {cursor !== null && (
        <div className={`${columns} pointer-events-none absolute inset-0`} aria-hidden="true">
          <span />
          <span className="block pr-5">
            <span className="relative block h-full">
              <span
                className="absolute inset-y-0 w-px bg-fg/50"
                style={{ left: `${cursor * 100}%` }}
              >
                <span className="absolute left-1/2 top-1 -translate-x-1/2 whitespace-nowrap rounded bg-fg px-1.5 py-0.5 font-mono text-xs text-page">
                  {formatMs(cursor * total)}
                </span>
              </span>
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
