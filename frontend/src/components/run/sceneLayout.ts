import type { RunStep, StepKind } from "@/components/run/runSteps";

export const CARD = { w: 256, h: 148 };
export const CALLER = { x: 0, w: 240, h: 208 };
export const HUB = { x: 480, r: 56 };
const COLUMN = 680;
const COLUMN_GAP = 356;
const ROW_GAP = 184;
const PER_COLUMN = 4;

export interface Point {
  x: number;
  y: number;
}

/** One machine: a model, index, database or tool. Repeat calls share it. */
export interface Machine {
  id: string;
  kind: StepKind;
  name: string;
  x: number;
  y: number;
  /** Indexes into the step list, in order. */
  calls: number[];
  /** All calls together. */
  duration: number;
  /** The longest single call. */
  longest: number;
}

export type Curve = [Point, Point, Point, Point];

export interface Scene {
  machines: Machine[];
  /** For each step, the wire its message travels on, caller side first. */
  wires: Curve[];
  /** For each step, which machine does the work. Null for the two ends. */
  machineOf: Array<Machine | null>;
  width: number;
  height: number;
  hub: Point;
}

const curve = (a: Point, b: Point): Curve => {
  const bend = Math.max(48, Math.abs(b.x - a.x) * 0.5);
  return [a, { x: a.x + bend, y: a.y }, { x: b.x - bend, y: b.y }, b];
};

/** A wire to a machine behind another column goes around it, over or under the scene. */
const around = (a: Point, b: Point, height: number): Curve => {
  const edge = b.y <= height / 2 ? -24 : height + 24;
  // Solves the curve's midpoint for `edge`.
  const y = (edge - 0.125 * (a.y + b.y)) / 0.75;
  return [a, { x: a.x + 40, y }, { x: b.x - 80, y }, b];
};

/** Lay the run out as the system it ran through. */
export function toScene(steps: RunStep[]): Scene {
  const byKey = new Map<string, Machine & { depth: number }>();
  const ofSpan = new Map<string, Machine & { depth: number }>();
  const isEnd = (s: RunStep) => s.kind === "request" || s.kind === "response";

  // A parent usually starts before its child, but clocks can disagree.
  const idOf = (s: RunStep) => `${s.kind}:${s.name}`;
  steps.forEach((step, i) => {
    if (isEnd(step)) return;
    const id = idOf(step);
    let machine = byKey.get(id);
    if (!machine) {
      const parent = step.parentId ? ofSpan.get(step.parentId) : undefined;
      machine = { id, kind: step.kind, name: step.name, x: 0, y: 0, calls: [], duration: 0, longest: 0, depth: parent ? parent.depth + 1 : 0 };
      byKey.set(id, machine);
    }
    machine.calls.push(i);
    if (step.part !== "return") machine.duration += step.duration ?? 0;
    machine.longest = Math.max(machine.longest, step.duration ?? 0);
    ofSpan.set(step.key, machine);
  });

  const machines = [...byKey.values()];
  const columns: (typeof machines)[] = [];
  for (let depth = 0; machines.some((m) => m.depth === depth); depth += 1) {
    const level = machines.filter((m) => m.depth === depth);
    for (let i = 0; i < level.length; i += PER_COLUMN) columns.push(level.slice(i, i + PER_COLUMN));
  }

  const tallest = Math.max(1, ...columns.map((c) => c.length));
  const height = Math.max(CALLER.h, (tallest - 1) * ROW_GAP + CARD.h);
  const middle = height / 2;
  columns.forEach((column, c) => {
    column.forEach((machine, i) => {
      machine.x = COLUMN + c * COLUMN_GAP;
      machine.y = middle + (i - (column.length - 1) / 2) * ROW_GAP - CARD.h / 2;
    });
  });

  const hub = { x: HUB.x, y: middle };
  const machineOf = steps.map((s) => (isEnd(s) ? null : (byKey.get(idOf(s)) ?? null)));
  const wires = steps.map((step, i): Curve => {
    const to = machineOf[i];
    if (!to) return curve({ x: CALLER.x + CALLER.w, y: middle }, { x: hub.x - HUB.r, y: middle });
    const from = step.parentId ? ofSpan.get(step.parentId) : undefined;
    const end = { x: to.x, y: to.y + CARD.h / 2 };
    const start =
      from && from.x < to.x
        ? { x: from.x + CARD.w, y: from.y + CARD.h / 2 }
        : { x: hub.x + HUB.r, y: middle };
    const blocked = machines.some((m) => m.x > start.x && m.x + CARD.w < end.x);
    return blocked ? around(start, end, height) : curve(start, end);
  });

  const width = columns.length
    ? COLUMN + (columns.length - 1) * COLUMN_GAP + CARD.w
    : HUB.x + HUB.r;
  return { machines, wires, machineOf, width, height, hub };
}

export function pointOn([a, b, c, d]: Curve, t: number): Point {
  const u = 1 - t;
  const mix = (p: number, q: number, r: number, s: number) =>
    u * u * u * p + 3 * u * u * t * q + 3 * u * t * t * r + t * t * t * s;
  return { x: mix(a.x, b.x, c.x, d.x), y: mix(a.y, b.y, c.y, d.y) };
}

export const pathOf = ([a, b, c, d]: Curve) =>
  `M${a.x} ${a.y}C${b.x} ${b.y} ${c.x} ${c.y} ${d.x} ${d.y}`;

export interface View {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The smallest view of the given shape that holds the box, never closer than `minW`. */
export function frame(box: View, aspect: number, pad: number, minW: number): View {
  const w = Math.max(minW, box.w + pad * 2, (box.h + pad * 2) * aspect);
  const h = w / aspect;
  return { x: box.x + box.w / 2 - w / 2, y: box.y + box.h / 2 - h / 2, w, h };
}

/** Break text into lines of at most `chars`, splitting words that do not fit. */
export function wrap(text: string, chars: number): string[] {
  const lines: string[] = [];
  for (const block of text.split("\n")) {
    let line = "";
    for (let word of block.split(/\s+/).filter(Boolean)) {
      while (word.length > chars) {
        if (line) lines.push(line);
        lines.push(word.slice(0, chars));
        word = word.slice(chars);
        line = "";
      }
      if (!word) continue;
      if (line && line.length + 1 + word.length > chars) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export const cut = (text: string, chars: number) =>
  text.length > chars ? `${text.slice(0, chars - 1).trimEnd()}…` : text;
