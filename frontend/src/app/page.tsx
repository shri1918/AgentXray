"use client";

import { ArrowRight, Cpu, GitBranch, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { StatusBadge } from "@/components/layout/StatusBadge";
import { useHealth } from "@/hooks/useHealth";
import { useAuthStore } from "@/stores/authStore";

export default function LandingPage() {
  const router = useRouter();
  const accessToken = useAuthStore((s) => s.accessToken);
  const { data: health, isLoading } = useHealth();

  useEffect(() => {
    if (accessToken) {
      router.replace("/dashboard");
    }
  }, [accessToken, router]);

  return (
    <div className="min-h-screen bg-[#060F20] text-slate-100">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-md border border-teal-500/40 bg-teal-500/15 font-mono text-xs font-bold text-teal-300">
            AX
          </span>
          <span className="text-base font-semibold tracking-tight">AgentXray</span>
        </div>

        <div className="flex items-center gap-3">
          <StatusBadge
            variant={
              isLoading ? "loading" : health?.status === "ok" ? "ok" : "degraded"
            }
          >
            {isLoading
              ? "Checking API..."
              : health?.status === "ok"
                ? `Backend Online (${health.storage_backend})`
                : "Backend Offline"}
          </StatusBadge>
          <Link
            href="/login"
            className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-teal-500/50"
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="rounded-md bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400"
          >
            Get Started
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 font-mono text-xs text-teal-300">
            Chrome DevTools for AI Applications
          </div>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-50 sm:text-5xl">
            Real-time visual observability for LLM apps, RAG pipelines, and AI agents.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            Point your existing OpenAI, Anthropic, Gemini, Ollama, or vLLM client at the AgentXray proxy or attach the lightweight Python SDK. Watch execution graphs, tool calls, token costs, latency, and local GPU telemetry live.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-md bg-teal-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-teal-400"
            >
              Create Account &amp; Project
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-md border border-slate-700 bg-[#0A1730] px-4 py-2.5 text-sm font-medium text-slate-200 hover:border-teal-500/40"
            >
              Sign in to Dashboard
            </Link>
          </div>
        </div>

        <div className="mt-14 grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-5">
            <GitBranch className="h-5 w-5 text-teal-400" />
            <h2 className="mt-3 text-sm font-semibold">Dynamic Execution Graphs</h2>
            <p className="mt-1 text-xs text-slate-400">
              Automatically builds interactive React Flow DAGs across LLM calls, parallel tool invocations, and RAG spans.
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-5">
            <ShieldCheck className="h-5 w-5 text-teal-400" />
            <h2 className="mt-3 text-sm font-semibold">Zero-Config Universal Proxy</h2>
            <p className="mt-1 text-xs text-slate-400">
              Streams OpenAI and Anthropic SSE chunks immediately while capturing TTFT, tool arguments, and actual usage.
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-5">
            <Cpu className="h-5 w-5 text-teal-400" />
            <h2 className="mt-3 text-sm font-semibold">Local-First &amp; GPU Telemetry</h2>
            <p className="mt-1 text-xs text-slate-400">
              Runs locally on SQLite with zero mandatory cloud services, plus live NVIDIA NVML or explicit simulator GPU metrics.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
