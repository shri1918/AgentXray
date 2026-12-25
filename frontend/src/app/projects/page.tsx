"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AppShell, PageHeader } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/layout/StatusBadge";
import { CodeBlock } from "@/components/ui/CodeBlock";
import { apiClient, getApiBaseUrl } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

export default function ProjectsPage() {
  const queryClient = useQueryClient();
  const { selectedProjectId, setSelectedProjectId } = useAuthStore();

  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDesc, setNewProjectDesc] = useState("");
  const [newKeyName, setNewKeyName] = useState("local-dev");
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [connectionOk, setConnectionOk] = useState<string | null>(null);

  const { data: orgs } = useQuery({
    queryKey: ["organizations"],
    queryFn: apiClient.listOrganizations,
  });
  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiClient.listProjects(),
  });

  const activeProject =
    projects?.find((p) => p.id === selectedProjectId) ?? projects?.[0] ?? null;

  const { data: apiKeys } = useQuery({
    queryKey: ["api-keys", activeProject?.id],
    queryFn: () => apiClient.listApiKeys(activeProject!.id),
    enabled: Boolean(activeProject?.id),
  });

  const { data: providers } = useQuery({
    queryKey: ["providers", activeProject?.id],
    queryFn: () => apiClient.listProviders(activeProject!.id),
    enabled: Boolean(activeProject?.id),
  });

  const createProjectMut = useMutation({
    mutationFn: apiClient.createProject,
    onSuccess: (proj) => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setSelectedProjectId(proj.id);
      setNewProjectName("");
      setNewProjectDesc("");
    },
  });

  const deleteProjectMut = useMutation({
    mutationFn: apiClient.deleteProject,
    onSuccess: () => {
      setConfirmDeleteId(null);
      setSelectedProjectId(null);
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });

  const createKeyMut = useMutation({
    mutationFn: ({ projectId, name }: { projectId: string; name: string }) =>
      apiClient.createApiKey(projectId, name),
    onSuccess: (created) => {
      setCreatedRawKey(created.raw_key ?? null);
      queryClient.invalidateQueries({ queryKey: ["api-keys", activeProject?.id] });
    },
  });

  const revokeKeyMut = useMutation({
    mutationFn: ({ projectId, keyId }: { projectId: string; keyId: string }) =>
      apiClient.revokeApiKey(projectId, keyId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["api-keys", activeProject?.id] });
    },
  });

  const toggleCaptureMut = useMutation({
    mutationFn: ({
      projectId,
      capture_prompts,
      redact_sensitive,
    }: {
      projectId: string;
      capture_prompts?: boolean;
      redact_sensitive?: boolean;
    }) =>
      apiClient.updateProject(projectId, {
        capture_prompts,
        redact_sensitive,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });

  const handleCreateProject = (e: FormEvent) => {
    e.preventDefault();
    if (!orgs?.length || !newProjectName.trim()) return;
    createProjectMut.mutate({
      organization_id: orgs[0].id,
      name: newProjectName.trim(),
      description: newProjectDesc.trim() || undefined,
    });
  };

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const runConnectionTest = async () => {
    try {
      const health = await apiClient.getReadiness();
      setConnectionOk(
        `Connected to ${health.service} ${health.version} on ${health.storage_backend}`,
      );
    } catch {
      setConnectionOk("No answer. Check the backend URL");
    }
  };

  const apiBase = getApiBaseUrl();
  const displayKey = createdRawKey ?? "ax_live_your_project_api_key";

  return (
    <AppShell>
      <PageHeader title="Projects" detail="Each project keeps its own traces and API keys" />

      <div className="panel grid gap-px bg-line! lg:grid-cols-12">
        <section aria-label="All projects" className="min-w-0 bg-card lg:col-span-4">
          <ul>
            {projects?.map((p) => {
              const active = activeProject?.id === p.id;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedProjectId(p.id)}
                    className={`block w-full border-b border-line px-5 py-4 text-left transition-colors focus-visible:-outline-offset-2 ${
                      active ? "bg-raised" : "hover:bg-sunken"
                    }`}
                  >
                    <span className="flex items-baseline justify-between gap-4">
                      <span className="truncate text-[15px]">{p.name}</span>
                      <span className="truncate font-mono text-xs text-fg-3">{p.slug}</span>
                    </span>
                    {p.description && (
                      <span className="mt-1 block text-sm text-fg-2">{p.description}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          <form onSubmit={handleCreateProject} className="space-y-3 p-5">
            <h2 className="text-base font-medium">New project</h2>
            <input
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="Name, like Support agent"
              aria-label="Project name"
              required
              className="field"
            />
            <input
              value={newProjectDesc}
              onChange={(e) => setNewProjectDesc(e.target.value)}
              placeholder="Description, optional"
              aria-label="Project description"
              className="field"
            />
            <button
              type="submit"
              disabled={createProjectMut.isPending || !orgs?.length}
              className="btn btn-primary"
            >
              Create project
            </button>
          </form>
        </section>

        <div className="min-w-0 bg-card lg:col-span-8">
          {!activeProject ? (
            <p className="px-5 py-12 text-sm text-fg-2 sm:px-8">
              Create a project to get an API key and setup snippets
            </p>
          ) : (
            <div className="divide-y divide-line">
              <section className="p-5 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h2 className="text-xl font-medium leading-7">{activeProject.name}</h2>
                    <p className="mt-1 truncate font-mono text-xs text-fg-3">{activeProject.id}</p>
                  </div>
                  {confirmDeleteId === activeProject.id ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => deleteProjectMut.mutate(activeProject.id)}
                        className="btn btn-danger"
                      >
                        Delete with all traces
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="btn btn-secondary"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(activeProject.id)}
                      className="btn btn-danger"
                    >
                      Delete project
                    </button>
                  )}
                </div>

                <div className="mt-6 space-y-3 text-sm">
                  <label className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={activeProject.capture_prompts}
                      onChange={(e) =>
                        toggleCaptureMut.mutate({
                          projectId: activeProject.id,
                          capture_prompts: e.target.checked,
                        })
                      }
                    />
                    Record full prompts and responses
                  </label>
                  <label className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={activeProject.redact_sensitive}
                      onChange={(e) =>
                        toggleCaptureMut.mutate({
                          projectId: activeProject.id,
                          redact_sensitive: e.target.checked,
                        })
                      }
                    />
                    Redact API keys and bearer tokens
                  </label>
                </div>
              </section>

              <section className="p-5 sm:p-8">
                <h2 className="text-base font-medium">API keys</h2>
                {createdRawKey && (
                  <div className="mt-4 rounded-lg border border-examined bg-examined-wash p-4 text-sm">
                    <p>Copy this key now. It is only shown once.</p>
                    <div className="mt-2 flex items-center gap-3">
                      <code className="min-w-0 flex-1 truncate font-mono text-[13px]">
                        {createdRawKey}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyText("raw-key", createdRawKey)}
                        className="btn btn-secondary"
                      >
                        {copiedId === "raw-key" ? (
                          <Check className="size-4" strokeWidth={1.5} />
                        ) : (
                          <Copy className="size-4" strokeWidth={1.5} />
                        )}
                        {copiedId === "raw-key" ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </div>
                )}

                <ul className="mt-4 border-b border-line text-sm">
                  {apiKeys?.map((k) => (
                    <li key={k.id} className="flex h-11 items-center gap-4 border-t border-line">
                      <span className="w-32 truncate sm:w-48">{k.name}</span>
                      <span className="min-w-0 truncate font-mono text-[13px] text-fg-2">
                        {k.key_prefix}…
                      </span>
                      <span className="ml-auto">
                        {k.revoked_at ? (
                          <StatusBadge variant="neutral">Revoked</StatusBadge>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              revokeKeyMut.mutate({ projectId: activeProject.id, keyId: k.id })
                            }
                            className="rounded text-bad underline-offset-4 hover:underline"
                          >
                            Revoke
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-5 flex max-w-[480px] gap-2">
                  <input
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="Key name"
                    aria-label="Key name"
                    className="field"
                  />
                  <button
                    type="button"
                    disabled={createKeyMut.isPending}
                    onClick={() =>
                      createKeyMut.mutate({
                        projectId: activeProject.id,
                        name: newKeyName || "default-key",
                      })
                    }
                    className="btn btn-primary"
                  >
                    Create key
                  </button>
                </div>
              </section>

              <section className="p-5 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h2 className="text-base font-medium">Connect your app</h2>
                  <div className="flex items-center gap-4 text-sm">
                    <span role="status" className="text-fg-2">
                      {connectionOk}
                    </span>
                    <button type="button" onClick={runConnectionTest} className="btn btn-secondary">
                      Test connection
                    </button>
                  </div>
                </div>

                <div className="mt-5 space-y-4">
                  <CodeBlock
                    title="1. Environment variables"
                    language="env"
                    code={`# Consumed by your OpenAI / LLM application:
OPENAI_API_KEY=your_openai_api_key
OPENAI_BASE_URL=${apiBase}/v1

# Consumed by AgentXray proxy header & Python SDK:
AGENTXRAY_API_KEY=${displayKey}
AGENTXRAY_PROJECT_ID=${activeProject.id}`}
                  />

                  <CodeBlock
                    title="2. Python example for OpenAI, Ollama or vLLM"
                    language="python"
                    code={`from openai import OpenAI
from agentxray import AgentXray

ax = AgentXray(api_key="${displayKey}", endpoint="${apiBase}")
client = OpenAI(base_url="${apiBase}/v1", default_headers=ax.proxy_headers())

with ax.trace("customer-question"):
    with ax.span("vector-search", span_type="retrieval_completed"):
        docs = ["AgentXray traces LLM + RAG pipelines"]
    resp = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[{"role": "user", "content": f"Context: {docs}"}],
    )`}
                  />
                </div>

                <h3 className="mt-8 text-sm text-fg-2">Where each provider is forwarded to</h3>
                <dl className="mt-2 border-b border-line text-sm">
                  {providers?.map((prov) => (
                    <div key={prov.id} className="flex h-10 items-center gap-4 border-t border-line">
                      <dt className="w-24 shrink-0">{prov.provider}</dt>
                      <dd className="truncate font-mono text-[13px] text-fg-2">{prov.base_url}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
