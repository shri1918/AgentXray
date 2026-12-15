import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/login/page";
import { DocsGuideContent } from "@/components/docs/DocsGuideContent";
import { KpiGrid } from "@/components/dashboard/KpiGrid";
import { ExecutionGraph } from "@/components/graph/ExecutionGraph";
import { SpanInspector } from "@/components/inspector/SpanInspector";
import { apiClient } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import type { AnalyticsSummary, Span } from "@/types/api";

function renderWithQuery(ui: ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("AgentXray Frontend Components", () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
    useUIStore.getState().setCurrency("USD");
    vi.restoreAllMocks();
  });

  it("submits login credentials and stores session", async () => {
    const loginSpy = vi.spyOn(apiClient, "login").mockResolvedValue({
      access_token: "jwt-access",
      refresh_token: "jwt-refresh",
      token_type: "bearer",
      expires_in_seconds: 1800,
      user: {
        id: "u1",
        email: "ada@example.com",
        full_name: "Ada Lovelace",
        is_active: true,
        created_at: new Date().toISOString(),
      },
    });

    renderWithQuery(<LoginPage />);
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: "ada@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: "StrongPass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => expect(loginSpy).toHaveBeenCalledTimes(1));
    expect(useAuthStore.getState().accessToken).toBe("jwt-access");
  });

  it("renders KPI analytics cards in USD and INR", () => {
    const summary: AnalyticsSummary = {
      total_requests: 42,
      successful_requests: 40,
      failed_requests: 2,
      error_rate: 4.76,
      avg_latency_ms: 210.5,
      p95_latency_ms: 850.0,
      total_input_tokens: 10000,
      total_output_tokens: 2500,
      total_cached_tokens: 500,
      total_tokens: 12500,
      estimated_cost_usd: 0.1234,
      estimated_cost_inr: 10.489,
      cost_unavailable_count: 0,
      active_projects: 2,
      provider_distribution: [{ provider: "openai", count: 42, tokens: 12500, cost_usd: 0.1234 }],
      model_usage: [],
      requests_over_time: [],
      latency_distribution: [],
      most_expensive_traces: [],
      slowest_traces: [],
      recent_traces: [],
    };

    const { rerender } = render(<KpiGrid summary={summary} />);
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText("$0.1234")).toBeInTheDocument();

    useUIStore.getState().setCurrency("INR");
    rerender(<KpiGrid summary={summary} />);
    expect(screen.getByText("₹10.4890")).toBeInTheDocument();
  });

  it("renders dynamic execution graph nodes and handles empty state", () => {
    const { rerender } = render(
      <ExecutionGraph
        graph={{ nodes: [], edges: [] }}
        selectedSpanId={null}
        onSelectSpan={vi.fn()}
      />,
    );
    expect(
      screen.getByText(/no execution spans recorded/i),
    ).toBeInTheDocument();

    rerender(
      <ExecutionGraph
        graph={{
          nodes: [
            {
              id: "trace:t1",
              span_id: null,
              label: "customer-question",
              span_type: "trace_root",
              status: "ok",
              provider: null,
              model: null,
              duration_ms: 150,
            },
            {
              id: "s1",
              span_id: "s1",
              label: "openai:gpt-4o-mini",
              span_type: "llm_request",
              status: "ok",
              provider: "openai",
              model: "gpt-4o-mini",
              duration_ms: 140,
            },
          ],
          edges: [{ id: "trace:t1->s1", source: "trace:t1", target: "s1" }],
        }}
        selectedSpanId="s1"
        onSelectSpan={vi.fn()}
      />,
    );
    expect(screen.getByText("customer-question")).toBeInTheDocument();
    expect(screen.getByText("openai:gpt-4o-mini")).toBeInTheDocument();
  });

  it("switches span inspector tabs cleanly", () => {
    const span: Span = {
      id: "span-1",
      trace_id: "trace-1",
      parent_span_id: null,
      span_type: "llm_request",
      name: "openai:gpt-4o-mini",
      status: "ok",
      provider: "openai",
      model: "gpt-4o-mini",
      started_at: new Date().toISOString(),
      ended_at: new Date().toISOString(),
      duration_ms: 120.5,
      ttft_ms: 35.2,
      tokens_per_second: 52.1,
      input_tokens: 100,
      output_tokens: 50,
      cached_tokens: 0,
      input_json: { messages: [{ role: "user", content: "hi" }] },
      output_json: { content: "hello back" },
      metadata_json: { finish_reason: "stop" },
      error_message: null,
    };

    render(<SpanInspector span={span} />);
    expect(screen.getByText("120.50 ms")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Output" }));
    expect(screen.getByText(/hello back/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Input" }));
    expect(screen.getByText(/\"role\": \"user\"/i)).toBeInTheDocument();
  });

  it("renders documentation guide and switches provider integration tabs", () => {
    render(<DocsGuideContent />);
    expect(
      screen.getByText(/How to Connect & Observe Your AI Applications/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Anthropic Claude" }));
    expect(
      screen.getByText(/examples\/anthropic-python\/main\.py/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Ollama \/ vLLM/i }));
    expect(screen.getByText(/examples\/ollama\/main\.py/i)).toBeInTheDocument();
  });
});
