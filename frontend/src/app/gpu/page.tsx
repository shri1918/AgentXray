"use client";

import { useQuery } from "@tanstack/react-query";
import { Cpu, Flame, Zap } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/layout/StatusBadge";
import { apiClient } from "@/services/api";

export default function GpuPage() {
  const [forceSimulator, setForceSimulator] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["gpu", forceSimulator],
    queryFn: () => apiClient.getGpuMetrics(forceSimulator),
    refetchInterval: 3_000,
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-lg font-semibold text-slate-100">
                Local GPU Telemetry
              </h1>
              {data && (
                <StatusBadge variant={data.is_simulated ? "loading" : "ok"}>
                  {data.is_simulated
                    ? "SIMULATED METRICS (No NVIDIA GPU)"
                    : `REAL HARDWARE (${data.source})`}
                </StatusBadge>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Polls pynvml on NVIDIA hosts every 3s or runs explicit local simulator mode
            </p>
          </div>

          <label className="flex items-center gap-2 rounded-md border border-slate-800 bg-[#0A1730] px-3 py-1.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={forceSimulator}
              onChange={(e) => setForceSimulator(e.target.checked)}
            />
            Force Simulator Mode
          </label>
        </div>

        {isLoading && (
          <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-6 text-xs text-slate-400">
            Reading GPU telemetry...
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {data?.devices.map((gpu) => (
            <div
              key={gpu.index}
              className="space-y-4 rounded-lg border border-slate-800 bg-[#0A1730] p-5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-teal-400" />
                  <span className="text-sm font-semibold text-slate-100">
                    {gpu.name}
                  </span>
                </div>
                <span className="font-mono text-xs text-slate-400">
                  GPU #{gpu.index}
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="flex justify-between text-slate-300">
                    <span>Compute Utilization</span>
                    <span className="font-mono">{gpu.gpu_utilization_pct}%</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-teal-400 transition-all"
                      style={{ width: `${Math.min(100, gpu.gpu_utilization_pct)}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-slate-300">
                    <span>VRAM Usage</span>
                    <span className="font-mono">
                      {gpu.memory_used_mb.toFixed(0)} / {gpu.memory_total_mb.toFixed(0)} MB ({gpu.vram_utilization_pct}%)
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-sky-400 transition-all"
                      style={{ width: `${Math.min(100, gpu.vram_utilization_pct)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-slate-800 pt-3 text-xs">
                <div className="flex items-center gap-2 text-slate-300">
                  <Flame className="h-3.5 w-3.5 text-amber-400" />
                  <span>
                    Temp: {gpu.temperature_c !== null ? `${gpu.temperature_c}°C` : "—"}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-300">
                  <Zap className="h-3.5 w-3.5 text-teal-400" />
                  <span>
                    Power:{" "}
                    {gpu.power_watts !== null
                      ? `${gpu.power_watts}W / ${gpu.power_limit_watts ?? "—"}W`
                      : "—"}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
