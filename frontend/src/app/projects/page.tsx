"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Key, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AppShell } from "@/components/layout/AppShell";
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
        `Connected (${health.service} v${health.version}, DB: ${health.storage_backend})`,
      );
    } catch {
      setConnectionOk("Connection test failed — check backend URL.");
    }
  };

  const apiBase = getApiBaseUrl();
  const displayKey = createdRawKey ?? "ax_live_your_project_api_key";

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-4 rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-4 shadow-sm lg:col-span-5">
            <h1 className="text-sm font-bold text-[#1b274a]">Projects</h1>
            <form onSubmit={handleCreateProject} className="space-y-2.5">
              <input
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="New project name (e.g. Support Agent)"
                required
                className="w-full rounded-lg border border-[#1b274a]/20 bg-white px-3 py-1.5 text-xs text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
              />
              <input
                value={newProjectDesc}
                onChange={(e) => setNewProjectDesc(e.target.value)}
                placeholder="Optional description"
                className="w-full rounded-lg border border-[#1b274a]/20 bg-white px-3 py-1.5 text-xs text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
              />
              <button
                type="submit"
                disabled={createProjectMut.isPending || !orgs?.length}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#f38c2b] px-3 py-1.5 text-xs font-bold text-[#1b274a] hover:bg-[#df7a1a] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Project
              </button>
            </form>

            <div className="space-y-1.5 pt-2">
              {projects?.map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedProjectId(p.id)}
                  className={`cursor-pointer rounded-lg border p-3 transition ${
                    activeProject?.id === p.id
                      ? "border-[#f38c2b] bg-[#f38c2b]/15"
                      : "border-[#1b274a]/15 bg-[#f5ebd8]/70 hover:border-[#f38c2b]/60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1b274a]">
                      {p.name}
                    </span>
                    <span className="font-mono text-[10px] text-[#1b274a]/65">
                      {p.slug}
                    </span>
                  </div>
                  {p.description && (
                    <p className="mt-1 text-[11px] text-[#1b274a]/75">{p.description}</p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-5 lg:col-span-7">
            {!activeProject ? (
              <div className="rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-8 text-center text-xs text-[#1b274a]/70">
                Create a project to generate API keys and view developer onboarding instructions.
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-[#1b274a]">
                        {activeProject.name} — Settings &amp; Privacy
                      </h2>
                      <div className="font-mono text-[11px] text-[#1b274a]/65">
                        Project ID: {activeProject.id}
                      </div>
                    </div>
                    {confirmDeleteId === activeProject.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => deleteProjectMut.mutate(activeProject.id)}
                          className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-500"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-[#1b274a]/25 px-2.5 py-1 text-xs font-semibold text-[#1b274a]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeProject.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-600/35 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Project
                      </button>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-4 text-xs font-medium text-[#1b274a]">
                    <label className="flex items-center gap-2">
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
                      Capture full prompts &amp; responses
                    </label>
                    <label className="flex items-center gap-2">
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
                      Auto-redact API keys &amp; bearer tokens
                    </label>
                  </div>
                </div>

                <div className="rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-4 shadow-sm">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#1b274a]">
                    <Key className="h-4 w-4 text-[#f38c2b]" />
                    Project API Keys
                  </div>

                  <div className="mt-3 flex gap-2">
                    <input
                      value={newKeyName}
                      onChange={(e) => setNewKeyName(e.target.value)}
                      placeholder="Key label"
                      className="flex-1 rounded-lg border border-[#1b274a]/20 bg-white px-3 py-1.5 text-xs text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        createKeyMut.mutate({
                          projectId: activeProject.id,
                          name: newKeyName || "default-key",
                        })
                      }
                      className="rounded-lg bg-[#f38c2b] px-3 py-1.5 text-xs font-bold text-[#1b274a] hover:bg-[#df7a1a]"
                    >
                      Generate Key
                    </button>
                  </div>

                  {createdRawKey && (
                    <div className="mt-3 rounded-xl border border-[#f38c2b]/50 bg-[#f38c2b]/15 p-3 text-xs">
                      <div className="font-bold text-[#1b274a]">
                        Copy your new API key now (shown once):
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg bg-[#1b274a] px-2.5 py-1.5 font-mono text-[11px] text-[#f38c2b]">
                        <span className="truncate">{createdRawKey}</span>
                        <button
                          type="button"
                          onClick={() => copyText("raw-key", createdRawKey)}
                          className="text-[#f5ebd8] hover:text-[#f38c2b]"
                        >
                          {copiedId === "raw-key" ? (
                            <Check className="h-3.5 w-3.5 text-[#f38c2b]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-3 space-y-1.5">
                    {apiKeys?.map((k) => (
                      <div
                        key={k.id}
                        className="flex items-center justify-between rounded-lg border border-[#1b274a]/15 bg-[#f5ebd8]/70 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-bold text-[#1b274a]">{k.name}</span>
                          <span className="ml-2 font-mono text-[11px] text-[#1b274a]/70">
                            {k.key_prefix}••••••••
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {k.revoked_at ? (
                            <StatusBadge variant="degraded">Revoked</StatusBadge>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                revokeKeyMut.mutate({
                                  projectId: activeProject.id,
                                  keyId: k.id,
                                })
                              }
                              className="text-xs font-semibold text-rose-700 hover:underline"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-4 shadow-sm">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#1b274a]">
                      Developer Onboarding &amp; Integration
                    </h2>
                    <button
                      type="button"
                      onClick={runConnectionTest}
                      className="rounded-lg border border-[#f38c2b] bg-[#f38c2b]/20 px-2.5 py-1 text-xs font-bold text-[#1b274a] hover:bg-[#f38c2b]"
                    >
                      Test Connection
                    </button>
                  </div>
                  {connectionOk && (
                    <div className="rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-2 font-mono text-[11px] font-semibold text-[#1b274a]">
                      {connectionOk}
                    </div>
                  )}

                  <div className="space-y-3 text-xs">
                    <CodeBlock
                      title="1. Application & SDK Environment Variables"
                      language="env"
                      code={`# Consumed by your OpenAI / LLM application:
OPENAI_API_KEY=your_openai_api_key
OPENAI_BASE_URL=${apiBase}/v1

# Consumed by AgentXray proxy header & Python SDK:
AGENTXRAY_API_KEY=${displayKey}
AGENTXRAY_PROJECT_ID=${activeProject.id}`}
                    />

                    <CodeBlock
                      title="2. OpenAI / Ollama / vLLM Python Example"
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

                    <div className="font-bold text-[#1b274a]">
                      3. Configured Upstream Provider Endpoints
                    </div>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {providers?.map((prov) => (
                        <div
                          key={prov.id}
                          className="rounded-lg border border-[#1b274a]/15 bg-[#f5ebd8] px-2.5 py-1.5 font-mono text-[11px]"
                        >
                          <span className="font-bold text-[#f38c2b]">{prov.provider}:</span>{" "}
                          <span className="text-[#1b274a]/80">{prov.base_url}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
