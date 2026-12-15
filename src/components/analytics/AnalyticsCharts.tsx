"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AnalyticsSummary } from "@/types/api";

export function AnalyticsCharts({ summary }: { summary: AnalyticsSummary }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Request &amp; Error Volume
        </h3>
        <div className="mt-3 h-64">
          {summary.requests_over_time.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              No request timeseries recorded yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary.requests_over_time}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="bucket" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#060F20",
                    borderColor: "#1e293b",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Requests"
                  stroke="#14b8a6"
                  fill="#14b8a6"
                  fillOpacity={0.2}
                />
                <Area
                  type="monotone"
                  dataKey="errors"
                  name="Errors"
                  stroke="#f43f5e"
                  fill="#f43f5e"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Provider Distribution
        </h3>
        <div className="mt-3 h-64">
          {summary.provider_distribution.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              No provider usage recorded yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.provider_distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="provider" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#060F20",
                    borderColor: "#1e293b",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" name="Requests" fill="#14b8a6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-4 lg:col-span-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Latency Distribution
        </h3>
        <div className="mt-3 h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={summary.latency_distribution}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="bucket" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#060F20",
                  borderColor: "#1e293b",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="count" name="Traces" fill="#38bdf8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
