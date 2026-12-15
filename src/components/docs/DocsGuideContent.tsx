"use client";

import {
  Activity,
  BookOpen,
  Cpu,
  GitBranch,
  Key,
  Layers,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { useState } from "react";
import { CodeBlock } from "@/components/ui/CodeBlock";
import { getApiBaseUrl } from "@/services/api";

type ProviderTab = "openai" | "nodejs" | "anthropic" | "ollama" | "gemini";

export function DocsGuideContent() {
  const [providerTab, setProviderTab] = useState<ProviderTab>("openai");
  const apiBase = getApiBaseUrl();

  const providerSnippets: Record<
    ProviderTab,
    { label: string; title: string; language: string; code: string; notes: string }
  > = {
    openai: {
      label: "OpenAI (Python)",
      title: "examples/openai-python/main.py",
      language: "python",
      notes:
        "Keep your real OPENAI_API_KEY in Authorization. AgentXray reads X-AgentXray-Key to isolate telemetry per project and strips it before forwarding upstream.",
      code: `import os
from openai import OpenAI

client = OpenAI(
    api_key=os.environ["OPENAI_API_KEY"],
    base_url="${apiBase}/v1",
    default_headers={"X-AgentXray-Key": os.environ["AGENTXRAY_API_KEY"]},
)

stream = client.chat.completions.create(
    model="gpt-4o-mini",
    stream=True,
    messages=[{"role": "user", "content": "Summarize our quarterly RAG metrics."}],
)

for chunk in stream:
    delta = chunk.choices[0].delta.content if chunk.choices else None
    if delta:
        print(delta, end="", flush=True)`,
    },
    nodejs: {
      label: "Node.js / TypeScript",
      title: "agent.ts",
      language: "typescript",
      notes:
        "Works as a drop-in baseURL redirect for the official openai npm package with zero application refactoring.",
      code: `import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: "${apiBase}/v1",
  defaultHeaders: {
    "X-AgentXray-Key": process.env.AGENTXRAY_API_KEY!,
  },
});

const response = await client.chat.completions.create({
  model: "gpt-4o-mini",
  messages: [{ role: "user", content: "List 3 tool-call debugging tips." }],
});
console.log(response.choices[0].message.content);`,
    },
    anthropic: {
      label: "Anthropic Claude",
      title: "examples/anthropic-python/main.py",
      language: "python",
      notes:
        "AgentXray implements a dedicated Anthropic Messages adapter at /v1/messages capturing tool_use blocks, cache tokens, and SSE stream events.",
      code: `import os
import httpx

with httpx.Client(base_url="${apiBase}", timeout=60.0) as client:
    resp = client.post(
        "/v1/messages",
        headers={
            "X-AgentXray-Key": os.environ["AGENTXRAY_API_KEY"],
            "x-api-key": os.environ["ANTHROPIC_API_KEY"],
            "anthropic-version": "2023-06-01",
        },
        json={
            "model": "claude-3-5-sonnet-20241022",
            "max_tokens": 256,
            "messages": [{"role": "user", "content": "Explain tool_use blocks."}],
        },
    )
    print(resp.json())`,
    },
    ollama: {
      label: "Ollama / vLLM (Local)",
      title: "examples/ollama/main.py",
      language: "python",
      notes:
        "No paid API keys required. Pass X-AgentXray-Provider: ollama (or vllm) to route requests to your local inference server (default http://localhost:11434/v1).",
      code: `import os
import httpx

with httpx.Client(base_url="${apiBase}", timeout=120.0) as client:
    resp = client.post(
        "/v1/chat/completions",
        headers={
            "X-AgentXray-Key": os.environ["AGENTXRAY_API_KEY"],
            "X-AgentXray-Provider": "ollama",
        },
        json={
            "model": "llama3.2",
            "messages": [{"role": "user", "content": "What is local-first AI?"}],
        },
    )
    print(resp.json()["choices"][0]["message"]["content"])`,
    },
    gemini: {
      label: "Google Gemini",
      title: "gemini_proxy.py",
      language: "python",
      notes:
        "Uses Gemini's OpenAI-compatible endpoint with your own GEMINI_API_KEY.",
      code: `import os
from openai import OpenAI

client = OpenAI(
    api_key=os.environ["GEMINI_API_KEY"],
    base_url="${apiBase}/v1",
    default_headers={
        "X-AgentXray-Key": os.environ["AGENTXRAY_API_KEY"],
        "X-AgentXray-Provider": "gemini",
    },
)

resp = client.chat.completions.create(
    model="gemini-2.5-flash",
    messages=[{"role": "user", "content": "Hello from AgentXray!"}],
)
print(resp.choices[0].message.content)`,
    },
  };

  const activeSnippet = providerSnippets[providerTab];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Header Banner */}
      <div className="rounded-xl border border-teal-500/25 bg-gradient-to-br from-[#0B1B36] via-[#0A1730] to-[#071124] p-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-teal-500/35 bg-teal-500/10 px-3 py-1 font-mono text-[11px] text-teal-300">
          <BookOpen className="h-3.5 w-3.5" />
          AgentXray Documentation &amp; Implementation Guide
        </div>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-50">
          How to Connect &amp; Observe Your AI Applications
        </h1>
        <p className="mt-2 max-w-3xl text-xs leading-relaxed text-slate-300">
          AgentXray works alongside your existing LLM application without requiring you to rebuild your agent or RAG pipeline. Use the{" "}
          <span className="font-mono text-teal-300">Universal LLM Proxy</span> for zero-code capture, the{" "}
          <span className="font-mono text-teal-300">Python SDK</span> for internal retrieval &amp; database spans, or{" "}
          <span className="font-mono text-teal-300">OTLP/HTTP</span> for OpenTelemetry pipelines.
        </p>

        <div className="mt-4 flex flex-wrap gap-2 text-[11px]">
          {[
            ["#quickstart", "1. Quickstart"],
            ["#env-vars", "2. Environment Variables"],
            ["#proxy-guides", "3. Provider Integrations"],
            ["#python-sdk", "4. Python SDK & RAG Spans"],
            ["#otlp-api", "5. OTLP & Span API"],
            ["#platform-guide", "6. Dashboard & Security"],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="rounded-md border border-slate-700/80 bg-[#060F20]/80 px-2.5 py-1 font-medium text-slate-300 transition hover:border-teal-500/50 hover:text-teal-200"
            >
              {label}
            </a>
          ))}
        </div>
      </div>

      {/* Section 1: Quickstart */}
      <section id="quickstart" className="space-y-4">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-teal-400" />
          <h2 className="text-base font-semibold text-slate-100">
            1. Local Quickstart (4 Steps)
          </h2>
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          {[
            {
              step: "01",
              title: "Start Platform",
              desc: "Run FastAPI on :8000 and Next.js on :3000 with SQLite (zero external infra).",
            },
            {
              step: "02",
              title: "Create Account",
              desc: "Register in the web UI to provision your personal organization.",
            },
            {
              step: "03",
              title: "Generate Key",
              desc: "Create a project in Projects and copy your ax_live_* API key.",
            },
            {
              step: "04",
              title: "Watch Live Traces",
              desc: "Point your LLM base_url or SDK at AgentXray and inspect the DAG live.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-lg border border-slate-800 bg-[#0A1730] p-4"
            >
              <div className="font-mono text-xs font-bold text-teal-400">
                STEP {item.step}
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-100">
                {item.title}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {item.desc}
              </p>
            </div>
          ))}
        </div>

        <CodeBlock
          title="Run AgentXray locally"
          language="bash"
          code={`# Terminal 1 — FastAPI Backend & SQLite Migrations
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000

# Terminal 2 — Next.js Dashboard
cd frontend
npm install
npm run dev

# Terminal 3 — Optional: Install Python SDK into your AI app environment
pip install -e ./sdk/python`}
        />
      </section>

      {/* Section 2: Environment Variables */}
      <section id="env-vars" className="space-y-4">
        <div className="flex items-center gap-2">
          <Key className="h-4 w-4 text-teal-400" />
          <h2 className="text-base font-semibold text-slate-100">
            2. Environment Variables (App vs. AgentXray)
          </h2>
        </div>
        <p className="text-xs text-slate-400">
          Your application keeps its own LLM provider credentials. AgentXray never stores or charges for provider credits and never logs API keys.
        </p>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Consumed by Your AI Application
            </div>
            <CodeBlock
              language="env"
              code={`# Your own LLM provider credentials (forwarded upstream, never stored)
OPENAI_API_KEY=sk-your-openai-key
ANTHROPIC_API_KEY=sk-ant-your-anthropic-key

# Redirect your OpenAI SDK traffic through AgentXray
OPENAI_BASE_URL=${apiBase}/v1`}
            />
          </div>

          <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-4 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-teal-300">
              Consumed by AgentXray SDK &amp; Headers
            </div>
            <CodeBlock
              language="env"
              code={`# Generated per-project in AgentXray (/projects)
AGENTXRAY_API_KEY=ax_live_xxxxxxxxxxxxxxxxxxxxx
AGENTXRAY_PROJECT_ID=your_project_uuid
AGENTXRAY_URL=${apiBase}`}
            />
          </div>
        </div>
      </section>

      {/* Section 3: Provider Integrations */}
      <section id="proxy-guides" className="space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-teal-400" />
          <h2 className="text-base font-semibold text-slate-100">
            3. Universal LLM Proxy Integrations
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          {(Object.keys(providerSnippets) as ProviderTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setProviderTab(tab)}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                providerTab === tab
                  ? "border-teal-500/60 bg-teal-500/15 text-teal-200"
                  : "border-slate-800 bg-[#0A1730] text-slate-400 hover:border-slate-700 hover:text-slate-200"
              }`}
            >
              {providerSnippets[tab].label}
            </button>
          ))}
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-4 space-y-3">
          <p className="text-xs text-slate-300">{activeSnippet.notes}</p>
          <CodeBlock
            title={activeSnippet.title}
            language={activeSnippet.language}
            code={activeSnippet.code}
          />
        </div>
      </section>

      {/* Section 4: Python SDK & Custom RAG Spans */}
      <section id="python-sdk" className="space-y-4">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-teal-400" />
          <h2 className="text-base font-semibold text-slate-100">
            4. Python SDK: Tracing RAG, Vector Search &amp; Database Queries
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-slate-400">
          An LLM proxy sees provider requests and tool calls, while internal database queries and vector searches never cross the proxy boundary. Wrap those operations with the{" "}
          <code className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-teal-300">
            AgentXray
          </code>{" "}
          SDK and pass{" "}
          <code className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-teal-300">
            ax.proxy_headers()
          </code>{" "}
          to link everything into one unified execution graph.
        </p>

        <CodeBlock
          title="examples/rag-agent/main.py (Sync + Async + @trace_fn)"
          language="python"
          code={`import os
import httpx
from agentxray import AgentXray

ax = AgentXray(
    api_key=os.environ["AGENTXRAY_API_KEY"],
    endpoint="${apiBase}",
)

@ax.trace_fn("rerank_documents", span_type="retrieval_completed")
def rerank(docs: list[str]) -> list[str]:
    return docs[:2]

with ax.trace("customer-question") as trace:
    with ax.span("vector-search", span_type="retrieval_started", input={"query": "refund policy"}) as rag:
        docs = ["30-day refund window", "Receipt required", "Digital items excluded"]
        rag.set_output({"hits": len(docs)})

    top_docs = rerank(docs)

    with ax.span("database-query", span_type="database_query", input={"table": "orders"}) as db:
        order = {"order_id": "ORD-101", "eligible": True}
        db.set_output(order)

    # Link the proxy LLM call straight into the active trace & parent span
    with httpx.Client(base_url=ax.endpoint, timeout=60.0) as client:
        client.post(
            "/v1/chat/completions",
            headers={
                **ax.proxy_headers(),
                "Authorization": f"Bearer {os.environ['OPENAI_API_KEY']}",
            },
            json={
                "model": "gpt-4o-mini",
                "messages": [
                    {"role": "system", "content": f"Docs: {top_docs} | Order: {order}"},
                    {"role": "user", "content": "Am I eligible for a refund?"},
                ],
            },
        )`}
        />
      </section>

      {/* Section 5: OTLP & HTTP Span API */}
      <section id="otlp-api" className="space-y-4">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-teal-400" />
          <h2 className="text-base font-semibold text-slate-100">
            5. Direct HTTP Span &amp; OpenTelemetry OTLP Ingestion
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <CodeBlock
            title="POST /v1/spans (Single or Batch)"
            language="bash"
            code={`curl -X POST ${apiBase}/v1/spans \\
  -H "Content-Type: application/json" \\
  -H "X-AgentXray-Key: ax_live_your_key" \\
  -d '{
    "trace_id": "trace-custom-1",
    "span_type": "database_query",
    "name": "postgres.select_users",
    "status": "ok",
    "duration_ms": 12.4,
    "input": {"table": "users"},
    "output": {"rows": 5},
    "finalize_trace": true
  }'`}
          />
          <CodeBlock
            title="POST /v1/otlp/v1/traces (OTLP/HTTP JSON)"
            language="bash"
            code={`# Point OpenTelemetry OTLP/HTTP JSON exporters to:
OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=${apiBase}/v1/otlp/v1/traces
OTEL_EXPORTER_OTLP_TRACES_HEADERS=X-AgentXray-Key=ax_live_your_key`}
          />
        </div>
      </section>

      {/* Section 6: Dashboard, Privacy & GPU */}
      <section id="platform-guide" className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <ShieldCheck className="h-4 w-4 text-teal-400" />
            Security, Redaction &amp; Isolation
          </div>
          <ul className="space-y-1.5 text-xs leading-relaxed text-slate-400">
            <li>
              • Project API keys (<code className="font-mono text-teal-300">ax_live_*</code>) are stored exclusively as SHA-256 hashes.
            </li>
            <li>
              • Toggle <strong className="text-slate-200">Capture Prompts</strong> and <strong className="text-slate-200">Auto-Redact Secrets</strong> per project under <strong className="text-slate-200">Projects</strong>.
            </li>
            <li>
              • Organizations enforce RBAC (<code className="font-mono text-slate-300">owner / admin / member / viewer</code>) and strict <code className="font-mono text-slate-300">project_id</code> isolation.
            </li>
          </ul>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Cpu className="h-4 w-4 text-teal-400" />
            Live Graph, Analytics &amp; GPU Telemetry
          </div>
          <ul className="space-y-1.5 text-xs leading-relaxed text-slate-400">
            <li>
              • Open <strong className="text-slate-200">Live Traces</strong> to watch WebSocket-streamed runs and click any node in the React Flow DAG to inspect <code className="font-mono text-slate-300">Overview / Input / Output / Metadata / Raw JSON</code>.
            </li>
            <li>
              • Customize USD per-1M-token rates in <strong className="text-slate-200">Analytics</strong> and switch the header toggle between <strong className="text-slate-200">USD</strong> and <strong className="text-slate-200">INR</strong>.
            </li>
            <li>
              • Monitor NVIDIA hardware via <code className="font-mono text-slate-300">pynvml</code> or inspect labeled local simulator metrics in <strong className="text-slate-200">GPU Monitor</strong>.
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
