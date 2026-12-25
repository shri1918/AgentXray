"use client";

import { useState, type ReactNode } from "react";
import { CodeBlock } from "@/components/ui/CodeBlock";
import { getApiBaseUrl } from "@/services/api";

const SECTIONS = [
  ["quickstart", "Quickstart"],
  ["env-vars", "Environment variables"],
  ["proxy-guides", "Provider integrations"],
  ["python-sdk", "Python SDK"],
  ["otlp-api", "Span API and OTLP"],
  ["platform-guide", "Security and dashboard"],
] as const;

const QUICKSTART = [
  ["Start the platform", "FastAPI on :8000 and Next.js on :3000, with SQLite and nothing else to run"],
  ["Create an account", "Registering also creates your organization"],
  ["Generate a key", "Create a project under Projects and copy its ax_live_* key"],
  ["Watch a run", "Point your LLM base_url or the SDK at AgentXray and open Traces"],
] as const;

type ProviderTab = "openai" | "nodejs" | "anthropic" | "ollama" | "gemini";

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="border-t border-line py-10 first:border-t-0 first:pt-0 lg:py-14">
      <h2 className="text-2xl font-medium leading-8">{title}</h2>
      <div className="mt-5 space-y-5 text-[15px] leading-6 text-fg-2">{children}</div>
    </section>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="code-inline text-fg">{children}</code>;
}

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
        "Works as a drop-in baseURL redirect for the official openai npm package with no other changes to your app.",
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
    <div className="grid gap-x-8 lg:grid-cols-12">
      <header className="pb-10 lg:col-span-9 lg:col-start-4 lg:pb-14">
        <h1 className="max-w-[720px] text-balance text-[36px] font-medium leading-[1.08] tracking-[-0.01em] sm:text-[48px] sm:tracking-[-0.02em]">
          How to connect &amp; observe your AI applications
        </h1>
        <p className="mt-6 max-w-[640px] text-[17px] leading-7 text-fg-2">
          AgentXray sits next to the app you already have. Send LLM calls through the proxy, wrap
          retrieval and database steps with the Python SDK, or export OpenTelemetry spans over
          OTLP/HTTP.
        </p>
      </header>

      <nav aria-label="On this page" className="mb-10 lg:col-span-3 lg:mb-0">
        <ol className="border-t border-line text-sm lg:sticky lg:top-24">
          {SECTIONS.map(([id, label], i) => (
            <li key={id} className="border-b border-line">
              <a
                href={`#${id}`}
                className="flex h-10 items-center gap-3 text-fg-2 transition-colors hover:text-fg"
              >
                <span className="w-4 tabular-nums text-fg-3">{i + 1}</span>
                {label}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="min-w-0 lg:col-span-9">
        <Section id="quickstart" title="Run it locally">
          <ol className="grid gap-x-8 sm:grid-cols-2">
            {QUICKSTART.map(([title, desc], i) => (
              <li key={title} className="flex gap-4 border-t border-line py-4">
                <span className="w-4 shrink-0 tabular-nums text-fg-3">{i + 1}</span>
                <span>
                  <span className="block font-medium text-fg">{title}</span>
                  {desc}
                </span>
              </li>
            ))}
          </ol>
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
        </Section>

        <Section id="env-vars" title="Environment variables">
          <p className="max-w-[640px]">
            Your app keeps its own provider credentials. AgentXray never stores them, logs them or
            charges for usage.
          </p>
          <h3 className="pt-2 font-medium text-fg">Read by your app</h3>
          <CodeBlock
            language="env"
            code={`# Your own LLM provider credentials (forwarded upstream, never stored)
OPENAI_API_KEY=sk-your-openai-key
ANTHROPIC_API_KEY=sk-ant-your-anthropic-key

# Redirect your OpenAI SDK traffic through AgentXray
OPENAI_BASE_URL=${apiBase}/v1`}
          />
          <h3 className="pt-2 font-medium text-fg">Read by the AgentXray SDK and headers</h3>
          <CodeBlock
            language="env"
            code={`# Generated per-project in AgentXray (/projects)
AGENTXRAY_API_KEY=ax_live_xxxxxxxxxxxxxxxxxxxxx
AGENTXRAY_PROJECT_ID=your_project_uuid
AGENTXRAY_URL=${apiBase}`}
          />
        </Section>

        <Section id="proxy-guides" title="Provider integrations">
          <div
            role="group"
            aria-label="Provider"
            className="flex gap-6 overflow-x-auto border-b border-line"
          >
            {(Object.keys(providerSnippets) as ProviderTab[]).map((tab) => (
              <button
                key={tab}
                type="button"
                aria-pressed={providerTab === tab}
                onClick={() => setProviderTab(tab)}
                className={`h-11 shrink-0 border-b text-[15px] transition-colors focus-visible:-outline-offset-2 ${
                  providerTab === tab
                    ? "border-fg text-fg"
                    : "border-transparent text-fg-2 hover:text-fg"
                }`}
              >
                {providerSnippets[tab].label}
              </button>
            ))}
          </div>
          <p className="max-w-[720px]">{activeSnippet.notes}</p>
          <CodeBlock
            title={activeSnippet.title}
            language={activeSnippet.language}
            code={activeSnippet.code}
          />
        </Section>

        <Section id="python-sdk" title="Trace retrieval and database steps in Python">
          <p className="max-w-[720px]">
            The proxy sees provider requests and tool calls. Vector searches and database queries never
            reach it. Wrap those with <Code>AgentXray</Code> and pass <Code>ax.proxy_headers()</Code>{" "}
            with your LLM calls, so everything lands in one execution graph.
          </p>
          <CodeBlock
            title="examples/rag-agent/main.py"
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

with ax.trace("customer-question"):
    with ax.span("vector-search", span_type="retrieval_started", input={"query": "refund policy"}) as rag:
        docs = ["30-day refund window", "Receipt required", "Digital items excluded"]
        rag.set_output({"hits": len(docs)})

    top_docs = rerank(docs)

    with ax.span("database-query", span_type="database_query", input={"table": "orders"}) as db:
        order = {"order_id": "ORD-101", "eligible": True}
        db.set_output(order)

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
        </Section>

        <Section id="otlp-api" title="Send spans over HTTP or OpenTelemetry">
          <CodeBlock
            title="POST /v1/spans, one or a batch"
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
            title="POST /v1/otlp/v1/traces, OTLP/HTTP JSON"
            language="bash"
            code={`# Point OpenTelemetry OTLP/HTTP JSON exporters to:
OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=${apiBase}/v1/otlp/v1/traces
OTEL_EXPORTER_OTLP_TRACES_HEADERS=X-AgentXray-Key=ax_live_your_key`}
          />
        </Section>

        <Section id="platform-guide" title="Security and dashboard">
          <div className="grid gap-x-8 gap-y-10 md:grid-cols-2">
            <div>
              <h3 className="font-medium text-fg">Security, redaction and isolation</h3>
              <ul className="mt-3">
                <li className="border-t border-line py-3">
                  Project keys (<Code>ax_live_*</Code>) are stored only as SHA-256 hashes
                </li>
                <li className="border-t border-line py-3">
                  Prompt recording and secret redaction are set per project, under Projects
                </li>
                <li className="border-t border-line py-3">
                  Members are <Code>owner</Code>, <Code>admin</Code>, <Code>member</Code> or{" "}
                  <Code>viewer</Code>, and data is isolated by <Code>project_id</Code>
                </li>
              </ul>
            </div>
            <div>
              <h3 className="font-medium text-fg">Traces, analytics and GPU</h3>
              <ul className="mt-3">
                <li className="border-t border-line py-3">
                  Open Traces to watch runs arrive, and select any step for its overview, input, output,
                  metadata and raw JSON
                </li>
                <li className="border-t border-line py-3">
                  Set prices per million tokens in Analytics, and switch between USD and INR in the header
                </li>
                <li className="border-t border-line py-3">
                  GPU monitor reads NVIDIA cards with <Code>pynvml</Code>, or shows labeled simulator
                  readings
                </li>
              </ul>
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}
