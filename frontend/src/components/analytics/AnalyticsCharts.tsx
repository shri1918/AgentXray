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
      <div className="rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-4 shadow-sm">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#1b274a]">
          Request &amp; Error Volume
        </h3>
        <div className="mt-3 h-64">
          {summary.requests_over_time.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-[#1b274a]/60">
              No request timeseries recorded yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary.requests_over_time}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d5c3a1" />
                <XAxis dataKey="bucket" stroke="#1b274a" fontSize={11} />
                <YAxis stroke="#1b274a" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#1b274a",
                    borderColor: "#f38c2b",
                    color: "#f5ebd8",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Requests"
                  stroke="#f38c2b"
                  fill="#f38c2b"
                  fillOpacity={0.25}
                />
                <Area
                  type="monotone"
                  dataKey="errors"
                  name="Errors"
                  stroke="#be123c"
                  fill="#be123c"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-4 shadow-sm">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#1b274a]">
          Provider Distribution
        </h3>
        <div className="mt-3 h-64">
          {summary.provider_distribution.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-[#1b274a]/60">
              No provider usage recorded yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.provider_distribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#d5c3a1" />
                <XAxis dataKey="provider" stroke="#1b274a" fontSize={11} />
                <YAxis stroke="#1b274a" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#1b274a",
                    borderColor: "#f38c2b",
                    color: "#f5ebd8",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" name="Requests" fill="#1b274a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-4 shadow-sm lg:col-span-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#1b274a]">
          Latency Distribution
        </h3>
        <div className="mt-3 h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={summary.latency_distribution}>
              <CartesianGrid strokeDasharray="3 3" stroke="#d5c3a1" />
              <XAxis dataKey="bucket" stroke="#1b274a" fontSize={11} />
              <YAxis stroke="#1b274a" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#1b274a",
                  borderColor: "#f38c2b",
                  color: "#f5ebd8",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="count" name="Traces" fill="#f38c2b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
