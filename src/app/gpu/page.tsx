"use client";

import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { AppShell, PageHeader } from "@/components/layout/AppShell";
import { apiClient } from "@/services/api";

export default function GpuPage() {
  const [forceSimulator, setForceSimulator] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["gpu", forceSimulator],
    queryFn: () => apiClient.getGpuMetrics(forceSimulator),
    refetchInterval: 3_000,
  });

  return (
    <AppShell>
      <PageHeader
        title="GPU monitor"
        detail={
          data
            ? data.is_simulated
              ? "Simulated readings, no NVIDIA GPU in use"
              : `Live readings from ${data.source}, every 3 seconds`
            : "Reads pynvml every 3 seconds on NVIDIA hosts"
        }
      >
        <label className="flex h-9 items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={forceSimulator}
            onChange={(e) => setForceSimulator(e.target.checked)}
          />
          Use the simulator
        </label>
      </PageHeader>

      {isLoading && <div className="panel p-5 text-sm text-fg-2">Reading GPU</div>}
      {isError && (
        <div role="alert" className="rounded-lg bg-bad-wash px-4 py-3 text-sm text-bad">
          Could not read GPU metrics
        </div>
      )}

      <div className="space-y-6">
        {data?.devices.map((gpu) => (
          <section key={gpu.index} className="panel">
            <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 px-5">
              <h2 className="text-base font-medium">{gpu.name}</h2>
              <span className="text-sm tabular-nums text-fg-3">GPU {gpu.index}</span>
            </div>
            <dl className="grid gap-px border-t border-line bg-line sm:grid-cols-2 xl:grid-cols-12">
              <Meter
                label="Compute"
                value={`${gpu.gpu_utilization_pct}`}
                unit="%"
                share={gpu.gpu_utilization_pct}
                className="xl:col-span-4"
              />
              <Meter
                label="Memory"
                value={gpu.memory_used_mb.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                unit={`of ${gpu.memory_total_mb.toLocaleString("en-US", { maximumFractionDigits: 0 })} MB`}
                share={gpu.vram_utilization_pct}
                className="xl:col-span-4"
              />
              <Reading
                label="Temperature"
                value={gpu.temperature_c !== null ? `${gpu.temperature_c}` : null}
                unit="°C"
                className="xl:col-span-2"
              />
              <Reading
                label="Power"
                value={gpu.power_watts !== null ? `${gpu.power_watts}` : null}
                unit={gpu.power_limit_watts !== null ? `of ${gpu.power_limit_watts} W` : "W"}
                className="xl:col-span-2"
              />
            </dl>
          </section>
        ))}
      </div>
    </AppShell>
  );
}

function Reading({
  label,
  value,
  unit,
  className = "",
  children,
}: {
  label: string;
  value: string | null;
  unit: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={`bg-card p-5 ${className}`}>
      <dt className="text-sm text-fg-2">{label}</dt>
      <dd className="mt-3 whitespace-nowrap text-[32px] font-medium leading-9 tabular-nums">
        {value ?? "No data"}
        {value !== null && <span className="ml-2 text-sm font-normal text-fg-3">{unit}</span>}
      </dd>
      {children}
    </div>
  );
}

/** A reading against its limit, on a ruled 0 to 100 scale. */
function Meter({
  share,
  ...reading
}: {
  label: string;
  value: string;
  unit: string;
  share: number;
  className?: string;
}) {
  const filled = Math.min(100, Math.max(0, share)) / 100;
  return (
    <Reading {...reading}>
      <dd className="mt-6">
        <div className="h-2 overflow-hidden rounded-[2px] bg-raised">
          <div
            className="h-full w-full origin-left bg-fg-2 transition-transform duration-300"
            style={{ transform: `scaleX(${filled})` }}
          />
        </div>
        <div className="mt-2 flex justify-between text-xs tabular-nums text-fg-3">
          <span>0</span>
          <span>{Math.round(share)}% used</span>
          <span>100%</span>
        </div>
      </dd>
    </Reading>
  );
}
