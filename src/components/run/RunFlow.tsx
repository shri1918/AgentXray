"use client";

import { ChevronLeft, ChevronRight, Maximize2, Pause, Play, RotateCcw, Scan } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BACK, OUT, RunScene, written } from "@/components/run/RunScene";
import { toScene } from "@/components/run/sceneLayout";
import { formatMs } from "@/components/run/runSpans";
import type { RunStep, StepKind } from "@/components/run/runSteps";

/** Playing time per step. Model calls get longer, so the reply can be read. */
const PLAY_MS: Partial<Record<StepKind, number>> = { request: 1800, model: 5600, response: 3000 };
const playMs = (step: RunStep) =>
  step.part === "whole" ? (PLAY_MS[step.kind] ?? 3200) : step.part === "call" ? 2400 : 2200;
/** Rest on the finished run before a showcase starts over. */
const REST_MS = 3500;
const SPEEDS = [0.5, 1, 2] as const;
const END = 0.999;

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const wantsStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Side({ title, text, shown, bad = false }: { title: string; text: string; shown: number; bad?: boolean }) {
  return (
    <div className="min-w-0 bg-page px-5 py-4">
      <h3 className="text-[13px] text-fg-3">{title}</h3>
      <p tabIndex={0} className={`mt-2 h-24 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-6 ${bad ? "text-bad" : "text-fg"}`}>
        {text.slice(0, Math.ceil(text.length * shown))}
      </p>
    </div>
  );
}

function Reading({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-fg-3">{label}</dt>
      <dd className="font-mono text-sm tabular-nums text-fg">{value}</dd>
    </div>
  );
}

/** One run played back through the system it used. */
export function RunFlow({
  steps,
  name,
  selectedId = null,
  onSelect,
  showcase = false,
}: {
  steps: RunStep[];
  name: string;
  selectedId?: string | null;
  onSelect?: (spanId: string) => void;
  /** For the public site: loops while on screen, until the visitor takes over. */
  showcase?: boolean;
}) {
  const shell = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 960, h: 540 });
  const [still] = useState(wantsStill);
  const [speed, setSpeed] = useState<number>(1);
  const [follow, setFollow] = useState(true);
  // Whole part: which step. Fraction: how far through it.
  const [clock, setClock] = useState(() => {
    const at = steps.findIndex((s) => s.kind !== "request" && s.kind !== "response" && s.spanId === selectedId);
    return at > 0 ? at + END : 0;
  });
  const [stopAt, setStopAt] = useState<number | null>(() => (clock > 0 || still || showcase ? null : steps.length));
  const [looping, setLooping] = useState(showcase && !still);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!stage.current) return;
    const watch = new ResizeObserver(([entry]) =>
      setSize({ w: Math.max(1, entry.contentRect.width), h: Math.max(1, entry.contentRect.height) }),
    );
    watch.observe(stage.current);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (stopAt === null) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // A frame can be stamped just before the effect ran, so never go backwards.
      const passed = Math.max(0, Math.min(64, now - last)) * speed;
      last = now;
      setClock((c) => {
        const at = Math.min(steps.length - 1, Math.floor(c));
        return Math.min(stopAt - 1 + END, c + passed / playMs(steps[at]));
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [stopAt, speed, steps]);

  useEffect(() => {
    if (stopAt !== null && clock >= stopAt - 1 + END) setStopAt(null);
  }, [clock, stopAt]);

  const index = Math.min(steps.length - 1, Math.floor(clock));
  const step = steps[index];
  const p = clamp(clock - index);
  const playing = stopAt !== null;
  const ended = clock >= steps.length - 1 + END;

  useEffect(() => {
    if (!looping || !stage.current) return;
    const watch = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.35 });
    watch.observe(stage.current);
    return () => watch.disconnect();
  }, [looping]);
  useEffect(() => {
    if (!looping) return;
    if (!visible) {
      setStopAt(null);
      return;
    }
    if (!ended) {
      setStopAt(steps.length);
      return;
    }
    const again = setTimeout(() => {
      setClock(0);
      setStopAt(steps.length);
    }, REST_MS);
    return () => clearTimeout(again);
  }, [looping, visible, ended, steps.length]);

  const select = useRef(onSelect);
  useEffect(() => {
    select.current = onSelect;
  });
  const { spanId } = step;
  useEffect(() => {
    if (spanId) select.current?.(spanId);
  }, [spanId, index]);

  const scene = useMemo(() => toScene(steps), [steps]);
  const total = steps[steps.length - 1].duration ?? Math.max(0, ...steps.map((s) => s.start + (s.duration ?? 0)));

  /** Show one step from its start, then stop there. */
  const show = (i: number) => {
    setLooping(false);
    setClock(still ? i + END : i);
    setStopAt(still ? null : i + 1);
  };

  const isEnd = step.kind === "request" || step.kind === "response";
  const work = isEnd ? p : step.part === "return" ? 1 : clamp((p - OUT) / (BACK - OUT));
  const failed = step.status === "error";
  const reply = step.part === "call" ? (work > 0 ? 1 : 0)
    : step.part === "return" ? (p > 0.6 ? 1 : 0)
    : step.kind === "model" && !failed ? written(step, work) : work >= 1 || (isEnd && p > 0.6) ? 1 : 0;
  const elapsed = step.kind === "request" ? 0
    : step.kind === "response" ? total
    : step.start + (step.part === "call" ? 0 : (step.duration ?? 0) * work);
  const tokens = steps.slice(0, index).reduce((n, s) => n + s.tokensIn + s.tokensOut, 0)
    + (work > 0 ? step.tokensIn : 0) + Math.round(step.tokensOut * reply);

  return (
    <div ref={shell} className="film flex flex-col [&:fullscreen]:h-screen">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-b border-line px-5 py-3">
        <p className="min-w-0 flex-1 basis-60 text-sm text-fg" aria-live={playing || looping ? "off" : "polite"}>
          {showcase && <span className="mr-3 text-fg-3">Sample run</span>}
          {step.action}
        </p>
        <dl className="flex gap-6 text-right">
          <Reading label="Run clock" value={formatMs(elapsed)} />
          <Reading label="Tokens" value={tokens.toLocaleString("en-US")} />
        </dl>
      </div>

      <div ref={stage} className={`h-[380px] min-h-0 overflow-hidden [:fullscreen>&]:h-auto [:fullscreen>&]:flex-1 ${showcase ? "sm:h-[420px]" : "sm:h-[540px]"}`}>
        <RunScene scene={scene} steps={steps} index={index} p={p} total={total} name={name} size={size} follow={follow} still={still} onOpen={show} />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line px-5 py-3">
        <div className="flex gap-2">
          <button type="button" aria-label="Previous step" className="btn btn-secondary px-2.5!" disabled={index === 0} onClick={() => show(index - 1)}>
            <ChevronLeft aria-hidden="true" className="size-4" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            className="btn btn-primary w-24"
            onClick={() => {
              setLooping(false);
              if (playing) return setStopAt(null);
              if (ended) setClock(0);
              setStopAt(steps.length);
            }}
          >
            {playing ? <Pause aria-hidden="true" className="size-4" strokeWidth={1.5} />
              : ended ? <RotateCcw aria-hidden="true" className="size-4" strokeWidth={1.5} />
              : <Play aria-hidden="true" className="size-4" strokeWidth={1.5} />}
            {playing ? "Pause" : ended ? "Replay" : "Play"}
          </button>
          <button type="button" aria-label="Next step" className="btn btn-secondary px-2.5!" disabled={index === steps.length - 1} onClick={() => show(index + 1)}>
            <ChevronRight aria-hidden="true" className="size-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="relative h-9 min-w-40 flex-1 basis-60 rounded has-focus-visible:outline-2 has-focus-visible:outline-examined">
          <div aria-hidden="true" className="absolute inset-x-0 top-1/2 flex h-2 -translate-y-1/2 gap-0.5">
            {steps.map((s, i) => (
              <span key={s.key} className={`relative flex-1 overflow-hidden rounded-sm ${s.status === "error" ? "bg-bad/40" : "bg-raised"}`}>
                <span className={`absolute inset-y-0 left-0 ${i === index ? "bg-examined" : s.status === "error" ? "bg-bad" : "bg-exposure"}`} style={{ width: `${i < index ? 100 : i === index ? p * 100 : 0}%` }} />
              </span>
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={steps.length - 1 + END}
            step={0.001}
            value={clock}
            aria-label="Position in the run"
            aria-valuetext={`Step ${index + 1} of ${steps.length}, ${step.name}`}
            onChange={(e) => {
              setLooping(false);
              setStopAt(null);
              setClock(Number(e.target.value));
            }}
            onKeyDown={(e) => {
              const by = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
              if (!by) return;
              e.preventDefault();
              show(Math.max(0, Math.min(steps.length - 1, index + by)));
            }}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </div>

        <div className="flex gap-2">
          <button type="button" className="btn btn-secondary w-14 px-0! tabular-nums" aria-label={`Speed ${speed} times, change`}
            onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed as (typeof SPEEDS)[number]) + 1) % SPEEDS.length])}>
            {speed}×
          </button>
          <button type="button" className="btn btn-secondary" aria-pressed={!follow} onClick={() => setFollow(!follow)}>
            <Scan aria-hidden="true" className="size-4" strokeWidth={1.5} />
            {follow ? "Show all" : "Follow"}
          </button>
          <button type="button" className="btn btn-secondary px-2.5!" aria-label="Full screen"
            onClick={() => {
              const change = document.fullscreenElement ? document.exitFullscreen() : shell.current?.requestFullscreen?.();
              // A browser may refuse full screen; the view works the same without it.
              change?.catch(() => undefined);
            }}>
            <Maximize2 aria-hidden="true" className="size-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      <div className={`gap-px border-t border-line bg-line sm:grid-cols-2 ${showcase ? "hidden" : "grid"}`}>
        <Side title={isEnd ? "Request" : `Sent to ${step.name}`} text={step.input} shown={1} />
        <Side
          title={step.part === "call" ? "Meanwhile" : failed ? "Error" : step.kind === "request" ? "Next" : step.kind === "response" ? "Response" : "Came back"}
          text={step.output}
          shown={reply}
          bad={failed}
        />
      </div>
    </div>
  );
}
