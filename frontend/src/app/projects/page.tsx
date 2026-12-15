"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Key, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { StatusBadge } from "@/components/layout/StatusBadge";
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
          <div className="space-y-4 rounded-lg border border-slate-800 bg-[#0A1730] p-4 lg:col-span-5">
            <h1 className="text-sm font-semibold text-slate-100">Projects</h1>
            <form onSubmit={handleCreateProject} className="space-y-2.5">
              <input
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder="New project name (e.g. Support Agent)"
                required
                className="w-full rounded-md border border-slate-700 bg-[#060F20] px-3 py-1.5 text-xs text-slate-100 focus:border-teal-400 focus:outline-none"
              />
              <input
                value={newProjectDesc}
                onChange={(e) => setNewProjectDesc(e.target.value)}
                placeholder="Optional description"
                className="w-full rounded-md border border-slate-700 bg-[#060F20] px-3 py-1.5 text-xs text-slate-100 focus:border-teal-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={createProjectMut.isPending || !orgs?.length}
                className="inline-flex items-center gap-1.5 rounded-md bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-50"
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
                  className={`cursor-pointer rounded-md border p-3 transition ${
                    activeProject?.id === p.id
                      ? "border-teal-500/50 bg-teal-500/10"
                      : "border-slate-800 bg-[#071124] hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-100">
                      {p.name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {p.slug}
                    </span>
                  </div>
                  {p.description && (
                    <p className="mt-1 text-[11px] text-slate-400">{p.description}</p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-5 lg:col-span-7">
            {!activeProject ? (
              <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-8 text-center text-xs text-slate-400">
                Create a project to generate API keys and view developer onboarding instructions.
              </div>
            ) : (
              <>
                <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-100">
                        {activeProject.name} — Settings &amp; Privacy
                      </h2>
                      <div className="font-mono text-[11px] text-slate-400">
                        Project ID: {activeProject.id}
                      </div>
                    </div>
                    {confirmDeleteId === activeProject.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => deleteProjectMut.mutate(activeProject.id)}
                          className="rounded bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-500"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeProject.id)}
                        className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Project
                      </button>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-4 text-xs">
                    <label className="flex items-center gap-2 text-slate-300">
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
                    <label className="flex items-center gap-2 text-slate-300">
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

                <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                    <Key className="h-4 w-4 text-teal-400" />
                    Project API Keys
                  </div>

                  <div className="mt-3 flex gap-2">
                    <input
                      value={newKeyName}
                      onChange={(e) => setNewKeyName(e.target.value)}
                      placeholder="Key label"
                      className="flex-1 rounded-md border border-slate-700 bg-[#060F20] px-3 py-1.5 text-xs text-slate-100 focus:border-teal-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        createKeyMut.mutate({
                          projectId: activeProject.id,
                          name: newKeyName || "default-key",
                        })
                      }
                      className="rounded-md bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400"
                    >
                      Generate Key
                    </button>
                  </div>

                  {createdRawKey && (
                    <div className="mt-3 rounded-md border border-teal-500/40 bg-teal-950/30 p-3 text-xs">
                      <div className="font-semibold text-teal-200">
                        Copy your new API key now (shown once):
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2 rounded bg-[#060F20] px-2.5 py-1.5 font-mono text-[11px] text-teal-300">
                        <span className="truncate">{createdRawKey}</span>
                        <button
                          type="button"
                          onClick={() => copyText("raw-key", createdRawKey)}
                          className="text-slate-300 hover:text-white"
                        >
                          {copiedId === "raw-key" ? (
                            <Check className="h-3.5 w-3.5 text-teal-400" />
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
                        className="flex items-center justify-between rounded border border-slate-800 bg-[#071124] px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-medium text-slate-200">{k.name}</span>
                          <span className="ml-2 font-mono text-[11px] text-slate-400">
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
                              className="text-xs text-rose-300 hover:text-rose-200"
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-100">
                      Developer Onboarding &amp; Integration
                    </h2>
                    <button
                      type="button"
                      onClick={runConnectionTest}
                      className="rounded border border-teal-500/40 bg-teal-500/10 px-2.5 py-1 text-xs text-teal-200 hover:bg-teal-500/20"
                    >
                      Test Connection
                    </button>
                  </div>
                  {connectionOk && (
                    <div className="rounded border border-teal-500/30 bg-teal-950/30 px-3 py-2 font-mono text-[11px] text-teal-200">
                      {connectionOk}
                    </div>
                  )}

                  <div className="space-y-2 text-xs text-slate-300">
                    <div className="font-medium text-slate-200">
                      1. Application &amp; SDK Environment Variables
                    </div>
                    <pre className="overflow-x-auto rounded border border-slate-800 bg-[#060F20] p-3 font-mono text-[11px] text-teal-200">
{`# Consumed by your OpenAI / LLM application:
OPENAI_API_KEY=your_openai_api_key
OPENAI_BASE_URL=${apiBase}/v1

# Consumed by AgentXray proxy header & Python SDK:
AGENTXRAY_API_KEY=${displayKey}
AGENTXRAY_PROJECT_ID=${activeProject.id}`}
                    </pre>

                    <div className="font-medium text-slate-200">
                      2. OpenAI / Ollama / vLLM Python Example
                    </div>
                    <pre className="overflow-x-auto rounded border border-slate-800 bg-[#060F20] p-3 font-mono text-[11px] text-slate-200">
{`from openai import OpenAI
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
                    </pre>

                    <div className="font-medium text-slate-200">
                      3. Configured Upstream Provider Endpoints
                    </div>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {providers?.map((prov) => (
                        <div
                          key={prov.id}
                          className="rounded border border-slate-800 bg-[#071124] px-2.5 py-1.5 font-mono text-[11px]"
                        >
                          <span className="text-teal-300">{prov.provider}:</span>{" "}
                          <span className="text-slate-400">{prov.base_url}</span>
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
