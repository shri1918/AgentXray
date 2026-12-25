"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AnalyticsSummary } from "@/types/api";

const DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Buckets arrive as "2026-12-25" or "2026-12-25 14:00", in UTC. */
function bucketLabel(bucket: string): string {
  const [day, hour] = bucket.split(" ");
  if (hour) return hour;
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? bucket : DAY.format(date);
}

const LATENCY_LABELS: Record<string, string> = {
  "<100ms": "Under 100 ms",
  "100-500ms": "100 to 500 ms",
  "0.5-1s": "500 to 1,000 ms",
  "1-3s": "1,000 to 3,000 ms",
  ">3s": "Over 3,000 ms",
};

function RankedList({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: Array<{ label: string; count: number }>;
  empty: string;
}) {
  const peak = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className="bg-card p-5">
      <h2 className="text-sm text-fg-2">{title}</h2>
      {rows.every((r) => r.count === 0) ? (
        <p className="mt-4 text-sm text-fg-2">{empty}</p>
      ) : (
        <ul className="mt-3">
          {rows.map((row) => (
            <li key={row.label} className="py-1.5 text-sm">
              <div className="flex justify-between gap-4">
                <span className="truncate">{row.label}</span>
                <span className="tabular-nums text-fg-2">{row.count.toLocaleString("en-US")}</span>
              </div>
              <div className="mt-1.5 h-1 rounded-sm bg-raised">
                <div
                  className="h-full rounded-sm bg-fg-3"
                  style={{ width: `${(row.count / peak) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function AnalyticsCharts({ summary }: { summary: AnalyticsSummary }) {
  const axis = {
    stroke: "var(--fg-3)",
    fontSize: 12,
    tickLine: false,
    axisLine: false,
    fontFamily: "var(--font-geist-mono)",
  } as const;

  return (
    <div className="panel grid gap-px bg-line! lg:grid-cols-12">
      <section className="flex min-w-0 flex-col bg-card p-5 lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
          <h2 className="text-fg-2">Requests over time</h2>
          <div className="flex gap-5 text-fg-2">
            <span className="flex items-center gap-2">
              <span className="h-0.5 w-3 bg-examined" />
              Requests
            </span>
            <span className="flex items-center gap-2">
              <span className="h-0.5 w-3 bg-fg-3" />
              Errors
            </span>
          </div>
        </div>
        <div className="mt-5 min-h-[320px] flex-1">
          {summary.requests_over_time.length === 0 ? (
            <div className="flex h-[320px] items-center justify-center text-sm text-fg-2">
              No requests recorded in this period
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%" minHeight={320}>
              <AreaChart
                data={summary.requests_over_time}
                margin={{ top: 8, right: 24, bottom: 0, left: 0 }}
              >
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="bucket" tickFormatter={bucketLabel} minTickGap={32} dy={8} {...axis} />
                <YAxis width={36} allowDecimals={false} {...axis} />
                <Tooltip
                  labelFormatter={(value) => bucketLabel(String(value))}
                  cursor={{ stroke: "var(--line-strong)" }}
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    border: "1px solid var(--line-strong)",
                    borderRadius: 8,
                    boxShadow: "0 8px 24px rgb(0 0 0 / 0.06)",
                    fontSize: 13,
                  }}
                  itemStyle={{ color: "var(--fg)", padding: 0 }}
                  labelStyle={{ color: "var(--fg-2)", marginBottom: 4 }}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Requests"
                  stroke="var(--examined)"
                  strokeWidth={2}
                  fill="var(--examined)"
                  fillOpacity={0.08}
                  activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="errors"
                  name="Errors"
                  stroke="var(--fg-3)"
                  strokeWidth={1.5}
                  fill="none"
                  activeDot={{ r: 3, stroke: "var(--card)", strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      <div className="grid gap-px bg-line sm:grid-cols-2 lg:col-span-4 lg:grid-cols-1">
        <RankedList
          title="Requests by provider"
          empty="No provider usage recorded yet"
          rows={summary.provider_distribution.map((p) => ({ label: p.provider, count: p.count }))}
        />
        <RankedList
          title="Traces by latency"
          empty="No latency recorded yet"
          rows={summary.latency_distribution.map((l) => ({
            label: LATENCY_LABELS[l.bucket] ?? l.bucket,
            count: l.count,
          }))}
        />
      </div>
    </div>
  );
}
