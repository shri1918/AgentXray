"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RunFilm } from "@/components/run/RunFilm";
import { formatMs } from "@/components/run/runSpans";
import { SAMPLE_RUN, SAMPLE_STEPS } from "@/components/run/sampleRun";
import { GpuReadout, StreamDiagram } from "@/components/site/LandingFigures";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { CodeBlock } from "@/components/ui/CodeBlock";
import { getApiBaseUrl } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

// Plays only in the browser. The placeholder holds its height, so the page does not jump.
const RunFlow = dynamic(() => import("@/components/run/RunFlow").then((m) => m.RunFlow), {
  ssr: false,
  loading: () => <div className="h-[598px] sm:h-[542px]" />,
});

type PreviewTab = "openai" | "sdk" | "anthropic" | "ollama";

const MODELS = [
  {
    provider: "OpenAI",
    models: "gpt-4o, gpt-4.1, gpt-4o-mini",
    connect: "POST /v1/chat/completions",
    records: "Streamed tokens, tool calls as they build up, cached-token pricing",
  },
  {
    provider: "Anthropic",
    models: "claude-sonnet-4, claude-3-5-sonnet, haiku",
    connect: "POST /v1/messages",
    records: "tool_use deltas and cache_read tokens, through its own adapter",
  },
  {
    provider: "Google Gemini",
    models: "gemini-2.5-flash, gemini-2.5-pro",
    connect: "X-AgentXray-Provider: gemini",
    records: "Time to first token, cost in USD and INR",
  },
  {
    provider: "Ollama",
    models: "llama3.2, qwen2.5, mistral",
    connect: "X-AgentXray-Provider: ollama",
    records: "Local inference speed next to GPU memory, with no paid API key",
  },
  {
    provider: "vLLM",
    models: "Any Hugging Face or OpenAI weights",
    connect: "X-AgentXray-Provider: vllm",
    records: "Tokens per second and latency on your own hardware",
  },
  {
    provider: "Python SDK and OTLP",
    models: "Vector stores, SQL, async tasks",
    connect: "POST /v1/spans",
    records: "The steps a proxy never sees, joined to the LLM calls around them",
  },
];

const STEPS = [
  {
    title: "Create an account and project",
    desc: "You get an organization and a project key that starts with ax_live_. Only its SHA-256 hash is stored.",
  },
  {
    title: "Point your app at the proxy, or attach the SDK",
    desc: "Set OPENAI_BASE_URL to /v1 and send X-AgentXray-Key. For retrieval and SQL steps, wrap them with the Python SDK.",
  },
  {
    title: "Open the run and read it",
    desc: "Spans arrive over a WebSocket and build the graph as they land. Select one to see its arguments, timing and cost.",
  },
];

const FEATURES = [
  ["Run playback", "Watch a call move between your app, models, tools and databases, one step at a time"],
  ["Execution graph", "Laid out automatically, with zoom, pan, a minimap and a five-tab span inspector"],
  ["Live updates that recover", "A WebSocket per project, duplicate events dropped, missed events replayed on reconnect"],
  ["Access and privacy", "Argon2id passwords, role-based membership, secret redaction, payload limits and audit logs"],
  ["Token counts you can trust", "Recorded usage is shown as recorded. When a provider sends none, it says unavailable"],
  ["SQLite or PostgreSQL", "Runs on its own with no containers, or centrally with asyncpg and Alembic"],
  ["Setup inside the app", "Copy-ready snippets with your key filled in, and a connection test for each project"],
];

const PREVIEW_TABS: ReadonlyArray<readonly [PreviewTab, string]> = [
  ["openai", "OpenAI"],
  ["sdk", "Python SDK"],
  ["anthropic", "Anthropic Claude"],
  ["ollama", "Ollama"],
];

const RUN_LENGTH = Math.max(...SAMPLE_RUN.map((s) => s.start + s.duration));

export default function LandingPage() {
  const router = useRouter();
  const accessToken = useAuthStore((s) => s.accessToken);
  const [previewTab, setPreviewTab] = useState<PreviewTab>("openai");
  const [stepId, setStepId] = useState("d");
  const apiBase = getApiBaseUrl();
  const step = SAMPLE_RUN.find((s) => s.id === stepId) ?? SAMPLE_RUN[0];

  useEffect(() => {
    if (accessToken) {
      router.replace("/dashboard");
    }
  }, [accessToken, router]);

  const previewSnippets: Record<PreviewTab, { title: string; code: string }> = {
    openai: {
      title: "OpenAI through the proxy",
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
      title: "Retrieval and database steps with the Python SDK",
      code: `from agentxray import AgentXray

ax = AgentXray(api_key="ax_live_your_key", endpoint="${apiBase}")

with ax.trace("customer-question"):
    with ax.span("vector-search", span_type="retrieval_completed"):
        docs = vector_db.search("refund policy")
    with ax.span("postgres-lookup", span_type="database_query"):
        order = db.find_order("ORD-101")`,
    },
    anthropic: {
      title: "Claude through the Messages proxy",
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
      title: "A local Ollama model",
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
    <div className="film min-h-screen">
      <SiteHeader />

      <main>
        {/* Hero: the statement, then one run playing */}
        <section>
          <div className="sheet enter grid gap-x-8 gap-y-8 pb-12 pt-14 lg:grid-cols-12 lg:items-end lg:pt-16">
            <h1 className="text-balance text-[40px] font-medium leading-[1.05] tracking-[-0.02em] sm:text-[56px] lg:col-span-8 lg:text-[72px] lg:tracking-[-0.03em]">
              See which step made your agent slow
            </h1>
            <div className="lg:col-span-4">
              <p className="text-[17px] leading-7 text-fg-2">
                AgentXray records every LLM call, retrieval and tool call in your app, then plays the
                run back so you can watch where the time went. It is open source and runs on your
                own machine.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/register" className="btn btn-lg btn-primary">
                  Create account
                </Link>
                <Link href="/docs" className="btn btn-lg btn-secondary">
                  Read the setup docs
                </Link>
              </div>
            </div>
          </div>

          <div className="border-y border-line">
            <div className="sheet">
              <div className="-mx-5 border-line sm:mx-0 sm:border-x">
                <RunFlow steps={SAMPLE_STEPS} name="customer-question" showcase />
              </div>
            </div>
          </div>
        </section>

        {/* The same run on one clock */}
        <section id="timeline">
          <div className="sheet grid gap-x-8 gap-y-6 pb-12 pt-20 lg:grid-cols-12 lg:items-end lg:pt-32">
            <h2 className="text-balance text-[32px] font-medium leading-[1.12] tracking-[-0.01em] sm:text-[44px] sm:tracking-[-0.02em] lg:col-span-8">
              Then read the same run on one clock
            </h2>
            <p className="text-base leading-[26px] text-fg-2 lg:col-span-4">
              Every step sits where it happened, to the millisecond. Select one to see what it took,
              what went in and what came out.
            </p>
          </div>
          <div className="border-y border-line bg-sunken">
            <div className="sheet">
              <div className="-mx-5 border-line sm:mx-0 sm:border-x">
                <RunFilm
                  spans={SAMPLE_RUN}
                  selectedId={step.id}
                  onSelect={setStepId}
                  rowHeight={56}
                />
                <dl
                  aria-live="polite"
                  className="grid grid-cols-2 border-t border-line text-sm lg:grid-cols-[208px_repeat(4,minmax(0,1fr))]"
                >
                  {[
                    ["Sample run", "customer-question"],
                    ["Step", step.name],
                    ["Took", `${formatMs(step.duration)}, ${Math.round((step.duration / RUN_LENGTH) * 100)}% of the run`],
                    ["Input", step.input],
                    ["Output", step.output],
                  ].map(([term, value], i) => (
                    <div
                      key={term}
                      className={`min-w-0 px-3 py-4 sm:px-5 lg:border-r lg:border-line lg:last:border-r-0 ${
                        i === 0 ? "hidden lg:block" : ""
                      }`}
                    >
                      <dt className="text-[13px] text-fg-3">{term}</dt>
                      <dd className={`mt-1 truncate tabular-nums ${term === "Took" ? "text-examined-text" : ""}`}>
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* Models: a ruled table */}
        <section id="models" className="sheet py-20 lg:py-32">
          <div className="grid gap-x-8 gap-y-6 lg:grid-cols-12 lg:items-end">
            <h2 className="text-balance text-[32px] font-medium leading-[1.12] tracking-[-0.01em] sm:text-[44px] sm:tracking-[-0.02em] lg:col-span-8">
              Cloud models, local models and your own code in the same run
            </h2>
            <p className="lg:col-span-4 lg:text-right">
              <Link href="/docs#proxy-guides" className="link text-[15px]">
                See the snippet for each provider
              </Link>
            </p>
          </div>

          <div className="mt-12 border-t border-line-strong">
            <div className="hidden h-10 grid-cols-12 items-center gap-8 text-[13px] text-fg-3 lg:grid">
              <span className="col-span-2">Provider</span>
              <span className="col-span-3">Models</span>
              <span className="col-span-3">How to connect</span>
              <span className="col-span-4">What gets recorded</span>
            </div>
            {MODELS.map((item) => (
              <div
                key={item.provider}
                className="grid gap-x-8 gap-y-1 border-t border-line py-5 text-[15px] leading-[22px] lg:grid-cols-12"
              >
                <h3 className="font-medium lg:col-span-2">{item.provider}</h3>
                <p className="text-fg-2 lg:col-span-3">{item.models}</p>
                <p className="break-words font-mono text-[13px] leading-[22px] text-fg-2 lg:col-span-3">
                  {item.connect}
                </p>
                <p className="text-fg-2 lg:col-span-4">{item.records}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Proxy */}
        <section id="product" className="border-t border-line">
          <div className="sheet grid lg:grid-cols-12">
            <div className="py-16 lg:col-span-5 lg:py-24 lg:pr-12">
              <h2 className="text-balance text-[32px] font-medium leading-[1.12] tracking-[-0.01em] sm:text-[40px]">
                Your users get the stream while AgentXray takes the copy
              </h2>
              <p className="mt-6 text-base leading-[26px] text-fg-2">
                Point your SDK’s <code className="code-inline text-fg">base_url</code> at AgentXray and add
                your project key. Chunks pass straight through to your app. Time to first token, tokens
                per second, tool calls and usage are recorded on the side.
              </p>
              <dl className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
                <div className="border-t border-line pt-4">
                  <dt className="text-[15px] font-medium">Provider keys are never stored</dt>
                  <dd className="mt-1 text-[15px] leading-[22px] text-fg-2">
                    They are forwarded with each request and kept out of trace payloads
                  </dd>
                </div>
                <div className="border-t border-line pt-4">
                  <dt className="text-[15px] font-medium">Late spans still find their place</dt>
                  <dd className="mt-1 text-[15px] leading-[22px] text-fg-2">
                    Parents and children are matched up even when async tasks finish out of order
                  </dd>
                </div>
              </dl>
            </div>
            <div className="-mx-5 border-t border-line bg-sunken sm:mx-0 sm:border-x lg:col-span-7 lg:border-t-0">
              <StreamDiagram />
            </div>
          </div>
        </section>

        {/* Integration */}
        <section className="border-t border-line">
          <div className="sheet grid gap-x-8 gap-y-10 py-20 lg:grid-cols-12 lg:py-32">
            <div className="min-w-0 lg:col-span-7">
              <div role="group" aria-label="Integration" className="mb-4 flex gap-6 overflow-x-auto border-b border-line">
                {PREVIEW_TABS.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={previewTab === key}
                    onClick={() => setPreviewTab(key)}
                    className={`h-11 shrink-0 border-b text-[15px] transition-colors focus-visible:-outline-offset-2 ${
                      previewTab === key
                        ? "border-fg text-fg"
                        : "border-transparent text-fg-2 hover:text-fg"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="lg:min-h-[384px]">
                <CodeBlock
                  title={previewSnippets[previewTab].title}
                  language="python"
                  code={previewSnippets[previewTab].code}
                />
              </div>
            </div>
            <div className="lg:col-span-4 lg:col-start-9">
              <h2 className="text-balance text-[32px] font-medium leading-[1.12] tracking-[-0.01em] sm:text-[40px]">
                Change one URL, keep the rest of your app
              </h2>
              <p className="mt-6 text-base leading-[26px] text-fg-2">
                The proxy covers LLM calls. For vector search and SQL, wrap the step with{" "}
                <code className="code-inline text-fg">ax.trace</code>,{" "}
                <code className="code-inline text-fg">ax.span</code> or{" "}
                <code className="code-inline text-fg">@ax.trace_fn</code>, or send OpenTelemetry
                spans over OTLP.
              </p>
              <h3 className="mt-10 text-[15px] font-medium">What a run is rebuilt from</h3>
              <ol className="mt-3 border-l border-line-strong font-mono text-[13px]">
                {["trace_root", "retrieval_completed", "llm_request", "tool_call", "llm_response"].map(
                  (stage) => (
                    <li key={stage} className="flex h-8 items-center gap-3 text-fg-2">
                      <span className="h-px w-3 bg-line-strong" />
                      {stage}
                    </li>
                  ),
                )}
              </ol>
            </div>
          </div>
        </section>

        {/* Analytics and GPU */}
        <section className="border-t border-line">
          <div className="sheet grid lg:grid-cols-12">
            <div className="order-2 -mx-5 border-t border-line bg-sunken sm:mx-0 sm:border-x lg:order-1 lg:col-span-7 lg:border-t-0">
              <GpuReadout />
            </div>
            <div className="py-16 lg:order-2 lg:col-span-5 lg:py-24 lg:pl-12">
              <h2 className="text-balance text-[32px] font-medium leading-[1.12] tracking-[-0.01em] sm:text-[40px]">
                What each run cost, and what the GPU was doing
              </h2>
              <p className="mt-6 text-base leading-[26px] text-fg-2">
                Follow request volume, error rate, P95 latency, the slowest traces and the most
                expensive ones. Prices per million tokens are yours to edit, and costs switch between
                USD and INR.
              </p>
              <p className="mt-4 text-base leading-[26px] text-fg-2">
                Running Ollama or vLLM? Compute, memory, temperature and power come from{" "}
                <code className="code-inline text-fg">pynvml</code>. With no NVIDIA card, a simulator
                fills in and says so.
              </p>
            </div>
          </div>
        </section>

        {/* Steps and features */}
        <section id="workflow" className="border-t border-line">
          <div className="sheet py-20 lg:py-32">
            <h2 className="max-w-[720px] text-balance text-[32px] font-medium leading-[1.12] tracking-[-0.01em] sm:text-[44px] sm:tracking-[-0.02em]">
              From sign-up to your first run on film
            </h2>
            <ol className="mt-12 grid border-t border-line-strong lg:grid-cols-12">
              {STEPS.map((item, i) => (
                <li
                  key={item.title}
                  className={`border-b border-line py-8 lg:border-b-0 lg:border-r lg:pr-8 lg:last:border-r-0 ${
                    ["lg:col-span-3", "lg:col-span-5 lg:pl-8", "lg:col-span-4 lg:pl-8"][i]
                  }`}
                >
                  <span className="text-sm tabular-nums text-fg-3">{i + 1}</span>
                  <h3 className="mt-6 text-balance text-xl font-medium leading-7">{item.title}</h3>
                  <p className="mt-2 text-[15px] leading-[22px] text-fg-2">{item.desc}</p>
                </li>
              ))}
            </ol>

            <div className="mt-20 grid gap-x-8 gap-y-6 lg:mt-24 lg:grid-cols-12">
              <h3 className="text-2xl font-medium leading-8 lg:col-span-4">What comes with it</h3>
              <dl className="lg:col-span-8">
                {FEATURES.map(([term, desc]) => (
                  <div
                    key={term}
                    className="grid gap-x-8 gap-y-1 border-t border-line py-4 text-[15px] leading-[22px] last:border-b sm:grid-cols-8"
                  >
                    <dt className="font-medium sm:col-span-3">{term}</dt>
                    <dd className="text-fg-2 sm:col-span-5">{desc}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* Closing */}
        <section className="border-t border-line">
          <div className="sheet grid gap-x-8 gap-y-8 py-20 lg:grid-cols-12 lg:items-end lg:py-24">
            <h2 className="text-balance text-[36px] font-medium leading-[1.08] tracking-[-0.01em] sm:text-[56px] sm:tracking-[-0.03em] lg:col-span-8">
              Put your next agent run on film
            </h2>
            <div className="lg:col-span-4">
              <p className="text-base leading-[26px] text-fg-2">
                Free and open source. Start a local workspace, or read the API and SDK guide first.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/register" className="btn btn-lg btn-primary">
                  Create account
                </Link>
                <Link href="/docs" className="btn btn-lg btn-secondary">
                  Read the guide
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
