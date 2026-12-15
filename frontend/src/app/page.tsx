"use client";

import {
  Activity,
  ArrowRight,
  BookOpen,
  Coins,
  Cpu,
  GitBranch,
  Layers,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/layout/StatusBadge";
import { CodeBlock } from "@/components/ui/CodeBlock";
import { useHealth } from "@/hooks/useHealth";
import { getApiBaseUrl } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

type PreviewTab = "openai" | "sdk" | "ollama";

export default function LandingPage() {
  const router = useRouter();
  const accessToken = useAuthStore((s) => s.accessToken);
  const { data: health, isLoading } = useHealth();
  const [previewTab, setPreviewTab] = useState<PreviewTab>("openai");
  const apiBase = getApiBaseUrl();

  useEffect(() => {
    if (accessToken) {
      router.replace("/dashboard");
    }
  }, [accessToken, router]);

  const previewSnippets: Record<PreviewTab, { title: string; code: string }> = {
    openai: {
      title: "Drop-in OpenAI Proxy",
      code: `from openai import OpenAI

client = OpenAI(
    base_url="${apiBase}/v1",
    default_headers={"X-AgentXray-Key": "ax_live_your_key"},
)

resp = client.chat.completions.create(
    model="gpt-4o-mini",
    stream=True,
    messages=[{"role": "user", "content": "Debug my RAG trace"}],
)`,
    },
    sdk: {
      title: "RAG + Database Span SDK",
      code: `from agentxray import AgentXray

ax = AgentXray(api_key="ax_live_your_key", endpoint="${apiBase}")

with ax.trace("customer-question"):
    with ax.span("vector-search", span_type="retrieval_completed"):
        docs = vector_db.search("refund policy")
    with ax.span("postgres-lookup", span_type="database_query"):
        order = db.find_order("ORD-101")`,
    },
    ollama: {
      title: "Local Ollama (Zero Paid APIs)",
      code: `import httpx

httpx.post(
    "${apiBase}/v1/chat/completions",
    headers={
        "X-AgentXray-Key": "ax_live_your_key",
        "X-AgentXray-Provider": "ollama",
    },
    json={"model": "llama3.2", "messages": [{"role": "user", "content": "Hi"}]},
)`,
    },
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#060F20] text-slate-100">
      {/* Subtle developer grid & teal glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(20,184,166,0.12),transparent_55%)]"
      />

      <header className="sticky top-0 z-20 border-b border-slate-800/70 bg-[#060F20]/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-md border border-teal-500/40 bg-teal-500/15 font-mono text-xs font-bold text-teal-300">
                AX
              </span>
              <span className="text-base font-semibold tracking-tight">
                AgentXray
              </span>
            </Link>
            <nav className="hidden items-center gap-5 text-xs font-medium text-slate-300 sm:flex">
              <Link href="/docs" className="hover:text-teal-300 transition">
                Documentation
              </Link>
              <a href="#features" className="hover:text-teal-300 transition">
                Architecture
              </a>
              <a href="#workflow" className="hover:text-teal-300 transition">
                How It Works
              </a>
            </nav>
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
              className="rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-teal-500/50"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-md bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-teal-400"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-6 py-14 space-y-16">
        {/* Hero */}
        <section className="grid items-start gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/35 bg-teal-500/10 px-3 py-1 font-mono text-xs text-teal-300">
              Chrome DevTools for AI Applications
            </div>
            <h1 className="mt-5 text-4xl font-bold tracking-tight text-slate-50 sm:text-5xl">
              Real-time visual observability for LLM apps, RAG, and AI agents.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Keep your existing application untouched. Redirect OpenAI, Anthropic, Gemini, Ollama, or vLLM requests through the zero-buffer AgentXray proxy or attach the Python SDK to watch live execution DAGs, tool calls, token costs, and GPU telemetry.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-md bg-teal-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-teal-400"
              >
                Create Account &amp; Project
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 rounded-md border border-teal-500/40 bg-teal-500/10 px-4 py-2.5 text-sm font-medium text-teal-200 transition hover:bg-teal-500/20"
              >
                <BookOpen className="h-4 w-4" />
                Implementation Docs
              </Link>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
              <span className="text-slate-500">Supports:</span>
              {["OpenAI", "Anthropic", "Gemini", "Ollama", "vLLM", "OTLP"].map(
                (name) => (
                  <span
                    key={name}
                    className="rounded border border-slate-800 bg-[#0A1730] px-2 py-0.5 text-slate-300"
                  >
                    {name}
                  </span>
                ),
              )}
            </div>
          </div>

          {/* Interactive Integration Preview Card */}
          <div className="rounded-xl border border-slate-800/90 bg-[#09152B] p-4 shadow-2xl lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div className="flex gap-1.5">
                {(
                  [
                    ["openai", "OpenAI Proxy"],
                    ["sdk", "Python SDK"],
                    ["ollama", "Ollama Local"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreviewTab(key)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      previewTab === key
                        ? "border border-teal-500/40 bg-teal-500/15 text-teal-200"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="font-mono text-[10px] text-slate-500">
                Zero-config capture
              </span>
            </div>

            <div className="mt-3">
              <CodeBlock
                title={previewSnippets[previewTab].title}
                language="python"
                code={previewSnippets[previewTab].code}
              />
            </div>

            <div className="mt-3 rounded-lg border border-slate-800/80 bg-[#060F20] p-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                Captured Execution Graph Pipeline
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                {[
                  ["trace_root", "border-slate-700 text-slate-200"],
                  ["retrieval_completed", "border-sky-500/40 text-sky-300"],
                  ["llm_request", "border-teal-500/40 text-teal-300"],
                  ["tool_call", "border-amber-500/40 text-amber-300"],
                  ["llm_response", "border-emerald-500/40 text-emerald-300"],
                ].map(([label, style], idx, arr) => (
                  <span key={label} className="inline-flex items-center gap-1.5">
                    <span
                      className={`rounded border bg-[#0A1730] px-2 py-0.5 ${style}`}
                    >
                      {label}
                    </span>
                    {idx < arr.length - 1 && (
                      <span className="text-slate-600">→</span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="workflow" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-100">
                Up and running in 3 minutes
              </h2>
              <p className="text-xs text-slate-400">
                Local-first by default with SQLite and in-memory WebSockets—no Docker or paid cloud required.
              </p>
            </div>
            <Link
              href="/docs"
              className="text-xs font-medium text-teal-300 hover:text-teal-200"
            >
              Read full setup guide →
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {[
              {
                num: "01",
                title: "Create a Project & API Key",
                body: "Sign up, create an isolated project, and generate a hashed ax_live_* key in the dashboard.",
              },
              {
                num: "02",
                title: "Point Base URL or Add SDK",
                body: "Set OPENAI_BASE_URL to /v1 with X-AgentXray-Key, or wrap RAG/DB calls using the Python SDK.",
              },
              {
                num: "03",
                title: "Inspect Live Graphs & Costs",
                body: "Watch WebSocket-streamed spans build interactive DAGs, inspect inputs/outputs, and track P95 latency.",
              },
            ].map((step) => (
              <div
                key={step.num}
                className="rounded-lg border border-slate-800 bg-[#0A1730] p-5"
              >
                <div className="font-mono text-xs font-bold text-teal-400">
                  STEP {step.num}
                </div>
                <h3 className="mt-2 text-sm font-semibold text-slate-100">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Feature Grid */}
        <section id="features" className="grid gap-4 md:grid-cols-3">
          {[
            {
              icon: <Layers className="h-5 w-5 text-teal-400" />,
              title: "Zero-Buffer Universal Proxy",
              desc: "Streams OpenAI and Anthropic SSE chunks immediately while capturing TTFT, tokens/sec, and tool arguments.",
            },
            {
              icon: <GitBranch className="h-5 w-5 text-teal-400" />,
              title: "Dynamic Execution Graphs",
              desc: "Automatically renders React Flow + Dagre parent-child DAGs resilient to out-of-order span arrivals.",
            },
            {
              icon: <Activity className="h-5 w-5 text-teal-400" />,
              title: "SDK & OpenTelemetry OTLP",
              desc: "Capture vector search, SQL queries, and async tasks via contextvars or standard OTLP/HTTP JSON exports.",
            },
            {
              icon: <Coins className="h-5 w-5 text-teal-400" />,
              title: "Token & USD/INR Cost Analytics",
              desc: "Track actual vs. unavailable usage, cached token savings, customizable pricing rates, and P95 latency.",
            },
            {
              icon: <ShieldCheck className="h-5 w-5 text-teal-400" />,
              title: "Multi-Tenant Isolation & Privacy",
              desc: "Argon2id auth, organization RBAC, hashed API keys, secret redaction, and per-project prompt toggles.",
            },
            {
              icon: <Cpu className="h-5 w-5 text-teal-400" />,
              title: "Local GPU Telemetry",
              desc: "Live NVIDIA utilization, VRAM, temperature, and power via pynvml—plus an explicit simulator fallback.",
            },
          ].map((feat) => (
            <div
              key={feat.title}
              className="rounded-lg border border-slate-800 bg-[#0A1730] p-5 transition hover:border-teal-500/40"
            >
              {feat.icon}
              <h3 className="mt-3 text-sm font-semibold text-slate-100">
                {feat.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                {feat.desc}
              </p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-slate-800/80 bg-[#050C1B] px-6 py-6 text-xs text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="font-mono">
            AgentXray · Open-source MIT License
          </div>
          <div className="flex items-center gap-5">
            <Link href="/docs" className="hover:text-teal-300">
              Documentation
            </Link>
            <Link href="/login" className="hover:text-teal-300">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-teal-300">
              Create Account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
