import type { StepKind } from "@/components/run/runSteps";

/** Line drawing for a step on the map, on a 32 unit square. */
export function StepGlyph({ kind, failed = false }: { kind: StepKind; failed?: boolean }) {
  const d: Record<StepKind, string> = {
    request: "M5 8h22v13H15l-6 5v-5H5zM10 13h12M10 17h7",
    model: "M9 9h14v14H9zM13 5v4M19 5v4M13 23v4M19 23v4M5 13h4M5 19h4M23 13h4M23 19h4M13 13h6v6h-6z",
    search: "M7 5h12v9M7 5v22h8M11 10h5M11 14h3M20 17a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M23.5 25l4 4",
    database: "M6 9c0-5 20-5 20 0s-20 5-20 0M6 9v14c0 5 20 5 20 0V9M6 16c0 5 20 5 20 0",
    tool: "M12 6c-4 0-3 4-3 6s-1 4-4 4c3 0 4 2 4 4s-1 6 3 6M20 6c4 0 3 4 3 6s1 4 4 4c-3 0-4 2-4 4s1 6-3 6M14 16h4",
    parse: "M5 7h22M5 12h9M5 17h9M5 22h9M18 12h9M18 17h9M18 22h9",
    work: "M6 6h20v20H6zM13 11l6 5-6 5z",
    response: `M27 8H5v13h12l6 5v-5h4z${failed ? "M13 11.5l6 6M19 11.5l-6 6" : "M11 14l3.5 3.5L21 11"}`,
  };
  return <path d={d[kind]} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />;
}
