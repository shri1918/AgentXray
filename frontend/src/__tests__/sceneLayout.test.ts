import { describe, expect, it } from "vitest";
import { CARD, frame, HUB, pointOn, toScene, wrap } from "@/components/run/sceneLayout";
import type { RunStep } from "@/components/run/runSteps";

const step = (key: string, over: Partial<RunStep> = {}): RunStep => ({
  key, spanId: key, kind: "tool", part: "whole", name: key, status: "ok", duration: 10, wait: 0, input: "", action: "", output: "",
  parentId: null, start: 0, tokensIn: 0, tokensOut: 0, rows: [], hits: 0, ...over,
});
const run = (...inner: RunStep[]) => [step("request", { kind: "request" }), ...inner, step("response", { kind: "response" })];

describe("toScene", () => {
  it("sends repeat calls to the same machine and adds up its time", () => {
    const scene = toScene(run(step("a", { kind: "model", name: "llama" }), step("b"), step("c", { kind: "model", name: "llama" })));
    expect(scene.machines.map((m) => [m.name, m.calls, m.duration])).toEqual([["llama", [1, 3], 20], ["b", [2], 10]]);
  });

  it("keeps the longest single call apart from the total", () => {
    const [llm, tool] = toScene(run(step("a", { name: "llm", duration: 60 }), step("b", { name: "llm", duration: 60 }), step("tool", { duration: 90 }))).machines;
    expect([llm.duration, llm.longest, tool.longest]).toEqual([120, 60, 90]);
  });

  it("starts a nested call at the machine that made it", () => {
    const scene = toScene(run(step("agent"), step("db", { parentId: "agent" })));
    const [agent, db] = scene.machines;
    expect(db.x).toBeGreaterThan(agent.x + CARD.w);
    expect(scene.wires[2][0].x).toBe(agent.x + CARD.w);
    expect(scene.wires[1][0].x).toBe(HUB.x + HUB.r);
  });

  it("never overlaps machines, even with many tools", () => {
    const { machines } = toScene(run(...Array.from({ length: 11 }, (_, i) => step(`t${i}`))));
    machines.forEach((a, i) => machines.slice(i + 1).forEach((b) => {
      expect(Math.abs(a.x - b.x) >= CARD.w || Math.abs(a.y - b.y) >= CARD.h).toBe(true);
    }));
  });

  it("routes a wire around the machines in between", () => {
    const scene = toScene(run(step("agent"), step("llm", { parentId: "agent" }), step("llm2", { name: "llm" })));
    const [agent] = scene.machines;
    const middle = pointOn(scene.wires[3], 0.5);
    expect(middle.y < agent.y || middle.y > agent.y + CARD.h).toBe(true);
  });

  it("handles a run with no steps", () => {
    const scene = toScene(run());
    expect(scene.machines).toEqual([]);
    expect(pointOn(scene.wires[0], 1).x).toBe(HUB.x - HUB.r);
  });
});

describe("helpers", () => {
  it("frames a box at the given shape", () => {
    const view = frame({ x: 0, y: 0, w: 100, h: 100 }, 2, 10, 0);
    expect(view).toEqual({ x: -70, y: -10, w: 240, h: 120 });
  });

  it("wraps text and splits long words", () => {
    expect(wrap("one two abcdefghij\nx", 7)).toEqual(["one two", "abcdefg", "hij", "x"]);
  });
});
