"use client";

import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Coins,
  Cpu,
  GitBranch,
  Layers,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/layout/StatusBadge";
import { BrandLogo, BrandMark } from "@/components/ui/BrandLogo";
import { CodeBlock } from "@/components/ui/CodeBlock";
import { useHealth } from "@/hooks/useHealth";
import { getApiBaseUrl } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

type PreviewTab = "openai" | "sdk" | "anthropic" | "ollama";

const MODEL_ECOSYSTEM = [
  {
    provider: "OpenAI",
    tag: "Cloud API",
    models: ["gpt-4o", "gpt-4.1", "gpt-4o-mini"],
    endpoint: "POST /v1/chat/completions",
    summary: "Zero-buffer SSE streaming, incremental tool_calls capture, and cached-token pricing.",
  },
  {
    provider: "Anthropic",
    tag: "Messages API",
    models: ["claude-sonnet-4", "claude-3-5-sonnet", "haiku"],
    endpoint: "POST /v1/messages",
    summary: "Dedicated Anthropic adapter parsing tool_use JSON deltas and cache_read tokens.",
  },
  {
    provider: "Google Gemini",
    tag: "OpenAI-Compat",
    models: ["gemini-2.5-flash", "gemini-2.5-pro"],
    endpoint: "X-AgentXray-Provider: gemini",
    summary: "Drop-in proxy telemetry with measured TTFT and USD/INR token cost attribution.",
  },
  {
    provider: "Ollama",
    tag: "100% Local",
    models: ["llama3.2", "qwen2.5", "mistral"],
    endpoint: "X-AgentXray-Provider: ollama",
    summary: "Zero paid API keys required. Correlate local inference speed with GPU VRAM telemetry.",
  },
  {
    provider: "vLLM",
    tag: "Self-Hosted",
    models: ["Any HF / OpenAI weight"],
    endpoint: "X-AgentXray-Provider: vllm",
    summary: "Measure tokens/sec throughput and custom cluster latency on your own hardware.",
  },
  {
    provider: "Python SDK & OTLP",
    tag: "RAG & Agents",
    models: ["Vector DBs", "SQL", "Async Tasks"],
    endpoint: "POST /v1/spans · /v1/otlp/v1/traces",
    summary: "Propagate trace context across async tasks and unify internal retrieval with LLM calls.",
  },
];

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
      title: "Drop-in OpenAI Proxy (Zero Rebuild)",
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
    anthropic: {
      title: "Anthropic Claude Messages Proxy",
      code: `import httpx

httpx.post(
    "${apiBase}/v1/messages",
    headers={
        "X-AgentXray-Key": "ax_live_your_key",
        "x-api-key": "sk-ant-your-key",
        "anthropic-version": "2023-06-01",
    },
    json={
        "model": "claude-3-5-sonnet-20241022",
        "max_tokens": 256,
        "messages": [{"role": "user", "content": "Hello!"}],
    },
)`,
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
    json={
        "model": "llama3.2",
        "messages": [{"role": "user", "content": "Hi"}],
    },
)`,
    },
  };

  return (
    <div className="min-h-screen bg-[#e7d7ba] text-[#1b274a]">
      {/* Sticky Glass Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#1b274a]/10 bg-[#e7d7ba]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3.5">
          <div className="flex items-center gap-8">
            <BrandLogo href="/" showTagline />
            <nav className="hidden items-center gap-6 text-xs font-semibold text-[#1b274a]/75 md:flex">
              <a href="#product" className="transition hover:text-[#f38c2b]">
                Product
              </a>
              <a href="#models" className="transition hover:text-[#f38c2b]">
                Models
              </a>
              <a href="#workflow" className="transition hover:text-[#f38c2b]">
                How It Works
              </a>
              <Link href="/docs" className="transition hover:text-[#f38c2b]">
                Docs
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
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
              className="rounded-xl border border-[#1b274a]/20 bg-[#fbf6ec] px-3.5 py-1.5 text-xs font-semibold text-[#1b274a] shadow-xs transition hover:border-[#f38c2b]"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-xl bg-[#f38c2b] px-4 py-1.5 text-xs font-bold text-[#1b274a] shadow-sm transition hover:bg-[#df7a1a]"
            >
              Start Free
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Band with Architectural Dot Grid */}
        <section className="ax-dot-grid border-b border-[#1b274a]/10">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-14 lg:grid-cols-12 lg:py-20">
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#f38c2b]/45 bg-[#fbf6ec] px-3.5 py-1.5 font-mono text-[11px] font-bold text-[#1b274a] shadow-xs">
                <Sparkles className="h-3.5 w-3.5 text-[#f38c2b]" />
                Chrome DevTools for AI Applications
              </div>

              <h1 className="text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-[#1b274a] sm:text-5xl">
                See inside every LLM call, RAG query, tool call &amp; GPU cycle.
              </h1>

              <p className="max-w-xl text-[15px] leading-relaxed text-[#1b274a]/80">
                AgentXray is an open-source, local-first visual observability platform for AI engineers. Redirect your existing LLM SDK traffic or attach our Python SDK to watch live execution graphs, debug tool payloads, and track real token costs—without rebuilding your app.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#f38c2b] px-5 py-3 text-sm font-bold text-[#1b274a] shadow-[0_10px_24px_-8px_rgba(243,140,43,0.65)] transition hover:-translate-y-0.5 hover:bg-[#df7a1a]"
                >
                  Create Free Account &amp; Project
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/docs"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#1b274a]/20 bg-[#fbf6ec] px-5 py-3 text-sm font-bold text-[#1b274a] shadow-xs transition hover:-translate-y-0.5 hover:border-[#f38c2b]"
                >
                  <BookOpen className="h-4 w-4 text-[#f38c2b]" />
                  Read Setup Docs
                </Link>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 text-xs font-semibold text-[#1b274a]/85">
                {[
                  "MIT Open Source",
                  "Zero Paid Cloud",
                  "Local SQLite Ready",
                  "Zero-Buffer SSE",
                ].map((badge) => (
                  <span
                    key={badge}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#1b274a]/15 bg-[#fbf6ec]/90 px-3 py-1 shadow-2xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#f38c2b]" />
                    {badge}
                  </span>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative rounded-3xl border border-[#1b274a]/15 bg-[#fbf6ec] p-3.5 shadow-[0_24px_60px_-20px_rgba(27,39,74,0.28)]">
                <div className="overflow-hidden rounded-2xl border border-[#1b274a]/10 bg-[#e7d7ba]">
                  <Image
                    src="/images/hero-observability.jpg"
                    alt="AgentXray inspecting AI execution graph nodes and tool calls"
                    width={1200}
                    height={800}
                    priority
                    className="h-auto w-full object-cover"
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#1b274a] px-4 py-3 text-xs text-[#f5ebd8]">
                  <span className="inline-flex items-center gap-2 font-mono font-bold text-[#f38c2b]">
                    <span className="h-2 w-2 rounded-full bg-[#f38c2b]" />
                    LIVE EXECUTION X-RAY
                  </span>
                  <span className="font-mono text-[11px] text-[#e7d7ba]">
                    Trace DAG · TTFT · Tool Args · USD/INR Cost
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-6xl space-y-24 px-6 py-16">
          {/* Supported Models & Providers Bento Grid */}
          <section id="models" className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#f38c2b]">
                  Universal Model Ecosystem
                </div>
                <h2 className="mt-1.5 text-3xl font-extrabold tracking-tight text-[#1b274a]">
                  One observability plane for every cloud &amp; local model
                </h2>
              </div>
              <Link
                href="/docs#proxy-guides"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#1b274a]/20 bg-[#fbf6ec] px-3.5 py-2 text-xs font-bold text-[#1b274a] transition hover:border-[#f38c2b]"
              >
                View integration snippets
                <ArrowRight className="h-3.5 w-3.5 text-[#f38c2b]" />
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {MODEL_ECOSYSTEM.map((item) => (
                <div
                  key={item.provider}
                  className="group flex flex-col justify-between rounded-2xl border border-[#1b274a]/12 bg-[#fbf6ec] p-5 shadow-[0_8px_24px_-12px_rgba(27,39,74,0.12)] transition duration-200 hover:-translate-y-0.5 hover:border-[#f38c2b]"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-extrabold text-[#1b274a]">
                        {item.provider}
                      </h3>
                      <span className="rounded-full bg-[#f38c2b]/20 px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-[#1b274a]">
                        {item.tag}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {item.models.map((m) => (
                        <span
                          key={m}
                          className="rounded-lg border border-[#1b274a]/12 bg-[#f5ebd8] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1b274a]"
                        >
                          {m}
                        </span>
                      ))}
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-[#1b274a]/75">
                      {item.summary}
                    </p>
                  </div>

                  <div className="mt-4 rounded-xl bg-[#1b274a] px-3 py-2 font-mono text-[11px] font-semibold text-[#f38c2b]">
                    {item.endpoint}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Visual Feature Showcase 1: Universal LLM Proxy */}
          <section
            id="product"
            className="grid items-center gap-10 rounded-3xl border border-[#1b274a]/12 bg-[#fbf6ec] p-6 shadow-[0_18px_48px_-20px_rgba(27,39,74,0.18)] lg:grid-cols-12 lg:p-10"
          >
            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-[#1b274a]/12 bg-[#e7d7ba] p-2">
                <Image
                  src="/images/proxy-architecture.jpg"
                  alt="AgentXray universal LLM proxy routing cloud and local models"
                  width={1200}
                  height={720}
                  className="h-auto w-full rounded-xl object-cover"
                />
              </div>
            </div>

            <div className="space-y-4 lg:col-span-6">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#1b274a] px-3 py-1 font-mono text-[11px] font-bold text-[#f38c2b]">
                <Layers className="h-3.5 w-3.5" />
                Zero-Buffer Reverse Proxy
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#1b274a] sm:text-3xl">
                Keep your existing app code. Stream tokens with zero added lag.
              </h2>
              <p className="text-sm leading-relaxed text-[#1b274a]/80">
                Point your SDK{" "}
                <code className="rounded bg-[#1b274a] px-1.5 py-0.5 font-mono text-xs text-[#f38c2b]">
                  base_url
                </code>{" "}
                to AgentXray and attach your project key. Upstream SSE chunks flow straight to your users while AgentXray records Time-to-First-Token, tokens/sec, tool calls, and actual usage asynchronously.
              </p>
              <div className="grid gap-3 pt-2 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#1b274a]/12 bg-[#f5ebd8] p-4">
                  <div className="text-xs font-extrabold text-[#1b274a]">
                    Your Credentials Stay Yours
                  </div>
                  <div className="mt-1 text-xs leading-relaxed text-[#1b274a]/75">
                    Provider keys are forwarded per request and never persisted or logged in trace payloads.
                  </div>
                </div>
                <div className="rounded-2xl border border-[#1b274a]/12 bg-[#f5ebd8] p-4">
                  <div className="text-xs font-extrabold text-[#1b274a]">
                    Out-of-Order Resilient
                  </div>
                  <div className="mt-1 text-xs leading-relaxed text-[#1b274a]/75">
                    Parent-child spans reconstruct complete DAGs even when async tasks finish out of sequence.
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Interactive 5-Line Integration Section */}
          <section className="grid items-start gap-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#f38c2b]">
                5-Line Integration
              </div>
              <h2 className="text-3xl font-extrabold tracking-tight text-[#1b274a]">
                Connect OpenAI, Claude, Ollama, or custom RAG in seconds
              </h2>
              <p className="text-sm leading-relaxed text-[#1b274a]/80">
                Combine proxy capture with our Python SDK context managers (
                <code className="font-mono font-bold">ax.trace</code>,{" "}
                <code className="font-mono font-bold">ax.span</code>,{" "}
                <code className="font-mono font-bold">@ax.trace_fn</code>) or OpenTelemetry OTLP exports to inspect vector retrieval and SQL queries beside LLM calls.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {(
                  [
                    ["openai", "OpenAI Proxy"],
                    ["sdk", "Python SDK (RAG)"],
                    ["anthropic", "Anthropic Claude"],
                    ["ollama", "Ollama Local"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreviewTab(key)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                      previewTab === key
                        ? "border-[#f38c2b] bg-[#f38c2b] text-[#1b274a] shadow-sm"
                        : "border-[#1b274a]/15 bg-[#fbf6ec] text-[#1b274a]/80 hover:border-[#f38c2b]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 lg:col-span-7">
              <CodeBlock
                title={previewSnippets[previewTab].title}
                language="python"
                code={previewSnippets[previewTab].code}
              />
              <div className="rounded-2xl border border-[#1b274a]/12 bg-[#fbf6ec] p-4 shadow-xs">
                <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-[#1b274a]/65">
                  Reconstructed Execution DAG Flow
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-[11px] font-bold">
                  {[
                    "trace_root",
                    "retrieval_completed",
                    "llm_request",
                    "tool_call",
                    "llm_response",
                  ].map((stage, idx, arr) => (
                    <span key={stage} className="inline-flex items-center gap-2">
                      <span
                        className={`rounded-lg px-2.5 py-1 ${
                          idx === 2 || idx === 3
                            ? "bg-[#f38c2b] text-[#1b274a]"
                            : "bg-[#1b274a] text-[#f5ebd8]"
                        }`}
                      >
                        {stage}
                      </span>
                      {idx < arr.length - 1 && (
                        <span className="text-[#f38c2b]">→</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Visual Feature Showcase 2: GPU & Analytics */}
          <section className="grid items-center gap-10 rounded-3xl border border-[#1b274a]/12 bg-[#fbf6ec] p-6 shadow-[0_18px_48px_-20px_rgba(27,39,74,0.18)] lg:grid-cols-12 lg:p-10">
            <div className="space-y-4 lg:col-span-6">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#1b274a] px-3 py-1 font-mono text-[11px] font-bold text-[#f38c2b]">
                <Cpu className="h-3.5 w-3.5" />
                Analytics &amp; Local GPU Telemetry
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#1b274a] sm:text-3xl">
                Track P95 latency, USD/INR token cost, and NVIDIA VRAM live
              </h2>
              <p className="text-sm leading-relaxed text-[#1b274a]/80">
                Monitor request volume, error rates, slowest traces, and most expensive runs with an editable per-million-token pricing registry. Running local Ollama or vLLM? Inspect live GPU compute, VRAM, temperature, and wattage via{" "}
                <code className="font-mono font-bold">pynvml</code>—or test anytime with labeled simulator mode.
              </p>
              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                {["USD & INR Toggle", "P95 Latency Buckets", "pynvml + Simulator"].map(
                  (pill) => (
                    <span
                      key={pill}
                      className="rounded-xl border border-[#1b274a]/15 bg-[#f5ebd8] px-3 py-1.5"
                    >
                      {pill}
                    </span>
                  ),
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-[#1b274a]/12 bg-[#e7d7ba] p-2">
                <Image
                  src="/images/gpu-inspector.jpg"
                  alt="AgentXray GPU telemetry and latency analytics illustration"
                  width={1200}
                  height={900}
                  className="h-auto w-full rounded-xl object-cover"
                />
              </div>
            </div>
          </section>

          {/* How It Works & Bento Capabilities */}
          <section id="workflow" className="space-y-8">
            <div className="mx-auto max-w-2xl space-y-2 text-center">
              <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#f38c2b]">
                3-Minute Onboarding
              </div>
              <h2 className="text-3xl font-extrabold tracking-tight text-[#1b274a]">
                From zero to live AI X-Ray in three steps
              </h2>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {[
                {
                  num: "01",
                  title: "Create Account & Project",
                  desc: "Sign up to provision your organization and generate an isolated SHA-256 hashed ax_live_* project key.",
                },
                {
                  num: "02",
                  title: "Route Proxy or Attach SDK",
                  desc: "Point OPENAI_BASE_URL to /v1 with X-AgentXray-Key, or trace RAG & SQL steps via the Python SDK.",
                },
                {
                  num: "03",
                  title: "Debug Graphs & Costs Live",
                  desc: "Watch WebSocket-streamed spans build React Flow DAGs, inspect tool arguments, and track latency.",
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="rounded-2xl border border-[#1b274a]/12 bg-[#fbf6ec] p-6 shadow-xs"
                >
                  <span className="inline-block rounded-lg bg-[#f38c2b] px-2.5 py-1 font-mono text-xs font-extrabold text-[#1b274a]">
                    STEP {step.num}
                  </span>
                  <h3 className="mt-3 text-base font-extrabold text-[#1b274a]">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#1b274a]/75">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {[
                {
                  icon: <GitBranch className="h-5 w-5 text-[#f38c2b]" />,
                  title: "Interactive React Flow DAG",
                  desc: "Dagre auto-layout, minimap, zoom/pan, animated running nodes, and 5-tab Span Inspector.",
                },
                {
                  icon: <Activity className="h-5 w-5 text-[#f38c2b]" />,
                  title: "WebSocket + HTTP Recovery",
                  desc: "Real-time /ws/projects/{id} updates paired with event deduplication and reconnect replay.",
                },
                {
                  icon: <ShieldCheck className="h-5 w-5 text-[#f38c2b]" />,
                  title: "Enterprise-Ready Security",
                  desc: "Argon2id auth, RBAC memberships, secret redaction, payload bounds, and audit logs.",
                },
                {
                  icon: <Coins className="h-5 w-5 text-[#f38c2b]" />,
                  title: "Honest Token Accounting",
                  desc: "Never invents token counts—clearly distinguishes recorded usage from unavailable metrics.",
                },
                {
                  icon: <Layers className="h-5 w-5 text-[#f38c2b]" />,
                  title: "SQLite Local or PostgreSQL",
                  desc: "Runs standalone with zero containers, or scales centrally via asyncpg + Alembic.",
                },
                {
                  icon: <BookOpen className="h-5 w-5 text-[#f38c2b]" />,
                  title: "Copy-Ready Onboarding",
                  desc: "Built-in interactive documentation and per-project connection tester.",
                },
              ].map((feat) => (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-[#1b274a]/12 bg-[#fbf6ec] p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-[#f38c2b]"
                >
                  <div className="inline-flex rounded-xl bg-[#1b274a] p-2.5">
                    {feat.icon}
                  </div>
                  <h3 className="mt-3 text-sm font-extrabold text-[#1b274a]">
                    {feat.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#1b274a]/75">
                    {feat.desc}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Bottom CTA Banner */}
          <section className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-[#1b274a] p-8 text-[#f5ebd8] shadow-xl lg:p-10">
            <div className="flex items-start gap-4">
              <BrandMark size={44} />
              <div className="max-w-xl space-y-1.5">
                <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#f38c2b]">
                  Open-Source &amp; Free Forever
                </div>
                <h2 className="text-2xl font-extrabold text-[#fbf6ec]">
                  Ready to X-Ray your AI agents and RAG pipelines?
                </h2>
                <p className="text-xs leading-relaxed text-[#e7d7ba]/85">
                  Create your local workspace in seconds or explore the full API &amp; SDK implementation guide.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-[#f38c2b] px-5 py-3 text-sm font-bold text-[#1b274a] transition hover:bg-[#df7a1a]"
              >
                Get Started Free
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 rounded-xl border border-[#e7d7ba]/30 px-5 py-3 text-sm font-semibold text-[#fbf6ec] transition hover:border-[#f38c2b] hover:text-[#f38c2b]"
              >
                Implementation Guide
              </Link>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-[#1b274a]/12 bg-[#dfd0b1] px-6 py-8 text-xs text-[#1b274a]/80">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 font-mono font-semibold">
            <BrandMark size={24} />
            <span>AgentXray · Open-source MIT License</span>
          </div>
          <div className="flex items-center gap-6 font-semibold">
            <Link href="/docs" className="hover:text-[#f38c2b]">
              Documentation
            </Link>
            <Link href="/login" className="hover:text-[#f38c2b]">
              Sign in
            </Link>
            <Link href="/register" className="hover:text-[#f38c2b]">
              Create Account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
