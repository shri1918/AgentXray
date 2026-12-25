"use client";

import { useEffect, useRef } from "react";
import { StepGlyph } from "@/components/run/StepGlyph";
import { CALLER, CARD, cut, frame, HUB, pathOf, pointOn, wrap, type Machine, type Scene, type View } from "@/components/run/sceneLayout";
import type { RunStep, StepKind } from "@/components/run/runSteps";
import { formatMs } from "@/components/run/runSpans";

/** A call plays as: message out, work, message back. */
export const OUT = 0.2;
export const BACK = 0.8;

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

const ROLE: Record<StepKind, string> = {
  request: "Request",
  model: "AI model",
  search: "Search",
  database: "Database",
  tool: "Tool",
  parse: "Parser",
  work: "Function",
  response: "Response",
};

const LINE_CHARS = 31;
const mono = { fontSize: 12, className: "font-mono fill-fg" };

/** How much of a model's reply has been written at work progress `w`. */
export function written(step: RunStep, w: number): number {
  return clamp((w - step.wait) / (1 - step.wait));
}

/** The inside of a machine while it works on `step`. Origin is the body's top left. */
function Inside({ step, w }: { step: RunStep; w: number }) {
  const failed = step.status === "error";
  if (step.part === "call") {
    return <text y="12" fontSize="12" className="fill-fg-2 font-mono">{cut(step.output, LINE_CHARS)}</text>;
  }
  if (failed && w >= 1) {
    return (
      <>
        {wrap(step.output, LINE_CHARS).slice(0, 3).map((line, i) => (
          <text key={i} y={12 + i * 18} fontSize={12} className="fill-bad font-mono">{line}</text>
        ))}
      </>
    );
  }

  if (step.kind === "model") {
    const done = written(step, w);
    if (done === 0) {
      // Reading the prompt: nothing has come back yet, only activity.
      return (
        <>
          {Array.from({ length: 56 }, (_, i) => {
            const wave = (Math.sin(w * 60 - i * 0.45) + Math.sin(w * 34 + i * 0.9)) / 4 + 0.5;
            const h = 6 + wave * 40;
            return <rect key={i} x={i * 4} y={28 - h / 2} width="1.5" height={h} className="fill-examined" opacity={0.2 + wave * 0.8} />;
          })}
        </>
      );
    }
    const text = step.output.slice(0, Math.ceil(step.output.length * done));
    const lines = wrap(text, LINE_CHARS);
    const shown = done < 1 ? lines.slice(-3) : lines.slice(0, 3);
    return (
      <>
        {shown.map((line, i) => (
          <text key={i} y={12 + i * 18} {...mono}>
            {done === 1 && i === 2 && lines.length > 3 ? cut(`${line} …`, LINE_CHARS) : line}
          </text>
        ))}
        {done < 1 && shown.length > 0 && (
          <rect x={shown[shown.length - 1].length * 7.21 + 3} y={2 + (shown.length - 1) * 18} width="7" height="13" className="fill-examined" />
        )}
      </>
    );
  }

  if (step.kind === "search" && step.rows.length === 0) {
    // Only a count was recorded, so draw that many pages and no invented titles.
    const pages = Math.min(step.hits || 8, 12);
    const beam = w * pages;
    return (
      <>
        {Array.from({ length: pages }, (_, i) => {
          const hit = step.hits > 0 && beam > i + 0.5;
          return (
            <g key={i} transform={`translate(${i * 19} ${hit ? 6 : 12})`} className={hit ? "stroke-examined" : "stroke-fg-3"}>
              <path d="M.75 .75h9l4 4v24h-13zM4 11h7M4 16h7M4 21h4" fill="none" />
            </g>
          );
        })}
        {w > 0 && w < 1 && <path d={`M${beam * 19} 0V46`} className="stroke-examined" strokeWidth="2" />}
      </>
    );
  }

  if (step.kind === "parse") {
    const raw = wrap(step.input.replace(/\n/g, " "), 13).slice(0, 3);
    return (
      <>
        {raw.map((line, i) => (
          <text key={i} y={12 + i * 18} fontSize={12} className="fill-fg-2 font-mono" opacity={1 - w * 0.5}>{line}</text>
        ))}
        {step.rows.slice(0, 3).map((row, i) => {
          const go = clamp(w * 3.4 - i * 0.9);
          return (
            <g key={i} opacity={go}>
              <path d={`M100 ${8 + i * 18}h${go * 14}`} className="stroke-examined" strokeWidth="1.5" />
              <text x={120} y={12 + i * 18} {...mono}>{cut(row, 14)}</text>
            </g>
          );
        })}
      </>
    );
  }

  // Search with documents, database, tool, function: rows arrive as they are read.
  const rows = step.rows.length ? step.rows : [step.output.replace(/\n/g, ", ")];
  const at = w * 3;
  return (
    <>
      {[0, 1, 2].map((i) => {
        const here = clamp((at - i) * 2 - 0.4);
        const reading = w > 0 && w < 1 && Math.floor(at) === i;
        return (
          <g key={i} transform={`translate(0 ${i * 18})`}>
            {reading && <rect x="-6" y="-2" width={CARD.w - 20} height="18" rx="4" className="fill-examined-wash" />}
            {rows[i] && here > 0 ? (
              <text y={12} {...mono} opacity={here}>{cut(rows[i], LINE_CHARS)}</text>
            ) : (
              (reading || w === 0) && <path d={`M0 8h${[150, 190, 120][i]}`} className={reading ? "stroke-examined" : "stroke-line-strong"} strokeWidth="1.5" />
            )}
          </g>
        );
      })}
    </>
  );
}

function MachineCard({
  machine,
  steps,
  index,
  p,
  total,
  slowest,
  onOpen,
}: {
  machine: Machine;
  steps: RunStep[];
  index: number;
  p: number;
  total: number;
  slowest: boolean;
  onOpen: (step: number) => void;
}) {
  const working = machine.calls.includes(index);
  // The latest call this machine has received by now.
  const arrived = p >= OUT || steps[index].part === "return";
  const seen = machine.calls.filter((c) => c < index || (c === index && arrived));
  const latest = seen.length ? steps[seen[seen.length - 1]] : null;
  const active = working && arrived;
  // Until a repeat call arrives, the machine still shows its last result.
  const w = active && steps[index].part !== "return" ? clamp((p - OUT) / (BACK - OUT)) : 1;
  const failed = latest?.status === "error" && (!working || w >= 1);
  const share = total > 0 ? clamp(machine.duration / total) : 0;
  const isCall = (c: number) => steps[c].part !== "return";
  const calls = machine.calls.filter(isCall).length;
  const open = () => onOpen(working ? index : (machine.calls.find((c) => c > index) ?? machine.calls[0]));

  return (
    <g
      transform={`translate(${machine.x} ${machine.y})`}
      role="button"
      tabIndex={0}
      aria-label={`${ROLE[machine.kind]} ${machine.name}, ${calls} ${calls === 1 ? "call" : "calls"}, ${formatMs(machine.duration)}`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      }}
      className="group cursor-pointer outline-none"
    >
      <title>{machine.name}</title>
      <rect x="-5" y="-5" width={CARD.w + 10} height={CARD.h + 10} rx="19" fill="none" strokeWidth="2" className="stroke-transparent group-focus-visible:stroke-examined" />
      <rect
        width={CARD.w}
        height={CARD.h}
        rx="14"
        strokeWidth="1.5"
        className={`fill-card transition-colors ${active && !failed ? "stroke-examined" : failed ? "stroke-bad" : "stroke-line-strong group-hover:stroke-fg-3"}`}
      />
      <g transform="translate(14 12) scale(.75)" className={active ? "text-examined" : latest ? "text-exposure" : "text-fg-3"}>
        <StepGlyph kind={machine.kind} />
      </g>
      <text x="48" y="22" fontSize="13" className="fill-fg">{cut(machine.name, calls > 1 ? 20 : 27)}</text>
      <text x="48" y="37" fontSize="11" className="fill-fg-3">{ROLE[machine.kind]}</text>
      {calls > 1 && (
        <text x={CARD.w - 14} y="22" fontSize="11" textAnchor="end" className="fill-fg-3 tabular-nums">
          {`call ${Math.max(1, seen.filter(isCall).length)} of ${calls}`}
        </text>
      )}
      <path d={`M0 48H${CARD.w}`} className="stroke-line" />
      <g transform="translate(14 58)" opacity={active || !latest ? 1 : 0.6}>
        {latest ? <Inside step={latest} w={w} /> : <text y="12" fontSize="12" className="fill-fg-3">Not called yet</text>}
      </g>
      <text x="14" y={CARD.h - 14} fontSize="11" className="fill-fg-2 tabular-nums">
        {machine.duration < 1 ? "<1 ms" : formatMs(machine.duration)}
      </text>
      <text x={CARD.w - 14} y={CARD.h - 14} fontSize="11" textAnchor="end" className={slowest ? "fill-fg tabular-nums" : "fill-fg-3 tabular-nums"}>
        {slowest ? "Slowest step, " : ""}{share < 0.01 ? "under 1%" : `${Math.round(share * 100)}%`} of run
      </text>
      <path d={`M14 ${CARD.h - 6}H${CARD.w - 14}`} className="stroke-line" strokeWidth="2" strokeLinecap="round" />
      {share >= 0.01 && (
        <path d={`M14 ${CARD.h - 6}h${(CARD.w - 28) * share}`} className="stroke-exposure" strokeWidth="2" strokeLinecap="round" />
      )}
    </g>
  );
}

/** The app in the middle. Each step is one segment of its ring. */
function Hub({ scene, steps, index, p, name }: { scene: Scene; steps: RunStep[]; index: number; p: number; name: string }) {
  const n = steps.length;
  const r = HUB.r - 7;
  const at = (a: number) => {
    const turn = a * Math.PI * 2 - Math.PI / 2;
    return `${(scene.hub.x + Math.cos(turn) * r).toFixed(2)} ${(scene.hub.y + Math.sin(turn) * r).toFixed(2)}`;
  };
  const gap = Math.min(0.012, 0.2 / n);
  const arc = (from: number, to: number) => `M${at(from)}A${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${at(to)}`;
  return (
    <g fill="none">
      <circle cx={scene.hub.x} cy={scene.hub.y} r={HUB.r} className="fill-card stroke-line-strong" strokeWidth="1.5" />
      {steps.map((s, i) => {
        const from = i / n + gap;
        const to = (i + 1) / n - gap;
        const done = i < index ? 1 : i === index ? p : 0;
        return (
          <g key={s.key} strokeWidth="4">
            <path d={arc(from, to)} className="stroke-raised" />
            {done > 0.01 && (
              <path d={arc(from, from + (to - from) * done)} className={i === index ? "stroke-examined" : s.status === "error" ? "stroke-bad" : "stroke-exposure"} />
            )}
          </g>
        );
      })}
      <text x={scene.hub.x} y={scene.hub.y - 1} fontSize="13" textAnchor="middle" className="fill-fg">Your app</text>
      <text x={scene.hub.x} y={scene.hub.y + 16} fontSize="11" textAnchor="middle" className="fill-fg-3 tabular-nums">
        {`${index + 1} of ${n}`}
      </text>
      <text x={scene.hub.x} y={scene.hub.y + HUB.r + 22} fontSize="12" textAnchor="middle" className="fill-fg-2 font-mono">{cut(name, 26)}</text>
    </g>
  );
}

function Caller({ scene, steps, index, p }: { scene: Scene; steps: RunStep[]; index: number; p: number }) {
  const first = steps[0];
  const last = steps[steps.length - 1];
  const answered = index === steps.length - 1 && p > 0.6 ? clamp((p - 0.6) / 0.35) : 0;
  const failed = last.status === "error";
  const answer = wrap(last.output.slice(0, Math.ceil(last.output.length * answered)), 29);
  const question = wrap(first.input, 29);
  return (
    <g transform={`translate(${CALLER.x} ${scene.hub.y - CALLER.h / 2})`}>
      <rect width={CALLER.w} height={CALLER.h} rx="14" strokeWidth="1.5" className={`fill-card ${answered > 0 ? (failed ? "stroke-bad" : "stroke-examined") : "stroke-line-strong"}`} />
      <text x="14" y="24" fontSize="11" className="fill-fg-3">Asked</text>
      {question.slice(0, 3).map((line, i) => (
        <text key={i} x="14" y={44 + i * 18} {...mono}>{i === 2 && question.length > 3 ? cut(`${line} …`, 29) : line}</text>
      ))}
      <path d={`M14 98H${CALLER.w - 14}`} className="stroke-line" />
      <text x="14" y="118" fontSize="11" className="fill-fg-3">{failed && answered > 0 ? "Failed" : "Answer"}</text>
      {answered === 0 && <text x="14" y="138" fontSize="12" className="fill-fg-3">Waiting</text>}
      {answer.slice(0, 4).map((line, i) => (
        <text key={i} x="14" y={138 + i * 18} fontSize="12" className={`font-mono ${failed ? "fill-bad" : "fill-fg"}`}>
          {i === 3 && answer.length > 4 ? cut(`${line} …`, 29) : line}
        </text>
      ))}
    </g>
  );
}

/** The message in flight: a dot with a short trail, carrying its real text. */
function Message({ scene, index, step, p }: { scene: Scene; index: number; step: RunStep; p: number }) {
  const wire = scene.wires[index];
  const end = step.kind === "request" || step.kind === "response";
  const returning = step.part === "return";
  const back = step.kind === "response" || returning || (!end && p > BACK);
  if (step.part === "call" && back) return null;
  const raw = end || returning ? clamp(p / 0.6) : back ? (p - BACK) / (1 - BACK) : p / OUT;
  if (raw <= 0 || raw >= 1) return null;
  const t = ease(raw);
  const bad = back && step.status === "error";
  const spot = (at: number) => pointOn(wire, back ? 1 - clamp(at) : clamp(at));
  const head = spot(t);
  const text = cut((back ? step.output : step.input).replace(/\s+/g, " "), 30);
  const width = text.length * 7.21 + 20;
  return (
    <g className={bad ? "fill-bad stroke-bad" : "fill-examined stroke-examined"}>
      {[1, 2, 3, 4, 5, 6].map((i) => {
        const q = spot(t - i * 0.035);
        return <circle key={i} cx={q.x} cy={q.y} r={5 - i * 0.6} stroke="none" opacity={0.6 - i * 0.085} />;
      })}
      <circle cx={head.x} cy={head.y} r="6" stroke="none" />
      <g opacity={clamp((1 - raw) * 5)}>
      <rect x={head.x - width / 2} y={head.y - 42} width={width} height="26" rx="8" strokeWidth="1" className="fill-raised" />
      <text x={head.x} y={head.y - 25} fontSize="12" textAnchor="middle" stroke="none" className="fill-fg font-mono">{text}</text>
      </g>
    </g>
  );
}

/** The whole system the run went through, with a camera that follows the call. */
export function RunScene({
  scene,
  steps,
  index,
  p,
  total,
  name,
  size,
  follow,
  still,
  onOpen,
}: {
  scene: Scene;
  steps: RunStep[];
  index: number;
  p: number;
  total: number;
  name: string;
  size: { w: number; h: number };
  follow: boolean;
  still: boolean;
  onOpen: (step: number) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const camera = useRef<View | null>(null);
  const step = steps[index];
  const machine = scene.machineOf[index];
  const aspect = size.w / size.h;

  let box: View = { x: 0, y: 0, w: scene.width, h: scene.height };
  let closest = 0;
  if (follow && machine) {
    // Hold the wire and the machine together, so both ends of the call are visible.
    const from = scene.wires[index][0];
    const narrow = size.w < 640;
    const left = narrow ? machine.x : Math.min(from.x - HUB.r * 2, machine.x);
    const top = narrow ? machine.y : Math.min(from.y - HUB.r, machine.y);
    const bottom = narrow ? machine.y + CARD.h : Math.max(from.y + HUB.r + 24, machine.y + CARD.h);
    box = { x: left, y: top, w: machine.x + CARD.w - left, h: bottom - top };
    closest = size.w / 1.6;
  } else if (follow && size.w < 640) {
    box = { x: 0, y: scene.hub.y - CALLER.h / 2, w: step.kind === "response" ? CALLER.w : HUB.x + HUB.r, h: CALLER.h };
  }
  const aim = frame(box, aspect, size.w < 640 ? 16 : 36, closest);

  useEffect(() => {
    const goal = { x: aim.x, y: aim.y, w: aim.w, h: aim.h };
    let raf = 0;
    let last = performance.now();
    const put = (v: View) => {
      camera.current = v;
      svg.current?.setAttribute("viewBox", `${v.x} ${v.y} ${v.w} ${v.h}`);
    };
    if (!camera.current || still) {
      put(goal);
      return;
    }
    const move = (now: number) => {
      const k = 1 - Math.exp(-Math.max(0, Math.min(64, now - last)) / 260);
      last = now;
      const c = camera.current ?? goal;
      const next = { x: c.x + (goal.x - c.x) * k, y: c.y + (goal.y - c.y) * k, w: c.w + (goal.w - c.w) * k, h: c.h + (goal.h - c.h) * k };
      const near = Math.abs(next.x - goal.x) + Math.abs(next.y - goal.y) + Math.abs(next.w - goal.w) < 0.5;
      put(near ? goal : next);
      if (!near) raf = requestAnimationFrame(move);
    };
    raf = requestAnimationFrame(move);
    return () => cancelAnimationFrame(raf);
  }, [aim.x, aim.y, aim.w, aim.h, still]);

  const longest = Math.max(...scene.machines.map((m) => m.longest));
  const drawn = new Map(scene.wires.map((wire, i) => [pathOf(wire), i]));

  return (
    <svg ref={svg} width={size.w} height={size.h} className="block" role="group" aria-label="Run map">
      <defs>
        <pattern id="run-dots" width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" className="fill-line" />
        </pattern>
      </defs>
      <rect x={-2000} y={-2000} width={scene.width + 4000} height={scene.height + 4000} fill="url(#run-dots)" />
      {[...drawn.keys()].map((d) => {
        const used = steps.some((s, i) => i < index && pathOf(scene.wires[i]) === d);
        const now = pathOf(scene.wires[index]) === d;
        return (
          <path key={d} d={d} fill="none" strokeWidth="1.5" strokeDasharray={used || now ? undefined : "3 6"}
            className={`transition-colors ${now ? "stroke-examined" : used ? "stroke-fg-3" : "stroke-line-strong"}`} />
        );
      })}
      <Caller scene={scene} steps={steps} index={index} p={p} />
      <Hub scene={scene} steps={steps} index={index} p={p} name={name} />
      {scene.machines.map((m) => (
        <MachineCard key={m.id} machine={m} steps={steps} index={index} p={p} total={total}
          slowest={scene.machines.length > 1 && m.longest === longest && longest >= total * 0.05} onOpen={onOpen} />
      ))}
      <Message scene={scene} index={index} step={step} p={p} />
    </svg>
  );
}
