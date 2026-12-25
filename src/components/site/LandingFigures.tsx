/** Figures for the landing page, drawn from what the product records. */

const CHUNKS = Array.from({ length: 46 }, (_, i) => {
  const n = Math.sin((i + 1) * 91.7) * 1000;
  return { at: 30 + i * 1.42, strength: 0.35 + (n - Math.floor(n)) * 0.65 };
});

function Lane({ name, note, children }: { name: string; note: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-line px-5 py-6 last:border-b-0 sm:px-8">
      <div className="flex flex-wrap justify-between gap-x-4 text-sm">
        <span>{name}</span>
        <span className="text-fg-3">{note}</span>
      </div>
      <div className="relative mt-4 h-14">{children}</div>
    </div>
  );
}

function Chunks() {
  return (
    <svg aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none" className="size-full text-exposure">
      {CHUNKS.map((c) => (
        <path
          key={c.at}
          d={`M${c.at.toFixed(2)} 0V10`}
          stroke="currentColor"
          strokeWidth="3"
          strokeOpacity={c.strength.toFixed(2)}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

/** The same chunks reach the app as they leave the provider; the record sits beside them. */
export function StreamDiagram() {
  return (
    <figure
      aria-label="Chunks from the provider reach your app unchanged while AgentXray records first token, speed and usage"
      className="flex h-full flex-col justify-center"
    >
      <Lane name="Provider sends" note="SSE chunks">
        <Chunks />
      </Lane>
      <Lane name="Your app receives" note="The same chunks, in the same order">
        <Chunks />
      </Lane>
      <Lane name="AgentXray records" note="Alongside, not in between">
        <span className="absolute inset-y-0 left-0 w-[30%] border-l border-line-strong" />
        <span className="absolute inset-y-0 left-[30%] border-l-2 border-examined" />
        <span className="absolute inset-y-0 right-[4.5%] border-r border-line-strong" />
        <span className="absolute left-0 top-1/2 w-[30%] border-t border-examined" />
        <span className="absolute left-[30%] right-[4.5%] top-1/2 border-t border-line-strong" />
        <span className="absolute bottom-0 left-2 text-[13px] text-examined-text">First token</span>
        <span className="absolute bottom-0 left-[calc(30%+12px)] text-[13px] text-fg-2">
          Tokens per second, tool calls, usage
        </span>
      </Lane>
    </figure>
  );
}

const LATENCY = [
  ["<100ms", 8],
  ["100-500ms", 41],
  ["0.5-1s", 63],
  ["1-3s", 29],
  [">3s", 6],
] as const;

const GPU = [
  ["Compute", "72", "%"],
  ["Memory", "18.4", "of 24 GB"],
  ["Temperature", "67", "°C"],
  ["Power", "312", "of 450 W"],
] as const;

/** Sample readings in the shape the analytics and GPU pages show them. */
export function GpuReadout() {
  const peak = Math.max(...LATENCY.map(([, n]) => n));
  return (
    <figure aria-label="Sample latency distribution and GPU readings" className="flex h-full flex-col">
      <div className="flex-1 px-5 pt-8 sm:px-8">
        <div className="flex flex-wrap justify-between gap-x-4 text-sm">
          <span>Traces by latency</span>
          <span className="text-fg-3">Sample data</span>
        </div>
        <div className="mt-8 grid grid-cols-5 gap-px">
          {LATENCY.map(([bucket, count]) => (
            <div key={bucket} className="flex flex-col">
              <div className="flex h-52 flex-col justify-end">
                <span
                  className={`pb-2 text-sm tabular-nums ${bucket === "1-3s" ? "text-examined-text" : "text-fg-2"}`}
                >
                  {count}
                </span>
                <span
                  className={bucket === "1-3s" ? "bg-examined" : "bg-exposure/25"}
                  style={{ height: `${(count / peak) * 100}%` }}
                />
              </div>
              <span className="border-t border-line-strong py-3 font-mono text-[11px] text-fg-3 sm:text-xs">
                {bucket}
              </span>
            </div>
          ))}
        </div>
        <p className="pb-8 pt-2 text-sm text-fg-2">
          P95 is <span className="tabular-nums text-examined-text">2,310 ms</span>, inside the 1-3s bucket
        </p>
      </div>
      <dl className="grid grid-cols-2 border-t border-line sm:grid-cols-4">
        {GPU.map(([term, value, unit]) => (
          <div key={term} className="border-line px-5 py-5 max-sm:odd:border-r max-sm:[&:nth-child(n+3)]:border-t sm:border-r sm:px-6 sm:last:border-r-0">
            <dt className="text-[13px] text-fg-3">{term}</dt>
            <dd className="mt-2 whitespace-nowrap text-[28px] font-medium leading-8 tabular-nums">
              {value}
              <span className="ml-1.5 text-sm font-normal text-fg-3">{unit}</span>
            </dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
