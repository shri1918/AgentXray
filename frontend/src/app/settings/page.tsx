"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { AppShell, PageHeader } from "@/components/layout/AppShell";
import { apiClient } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { user, setUser } = useAuthStore();
  // Null until edited, so the saved name still shows when the session loads after a refresh.
  const [editedName, setFullName] = useState<string | null>(null);
  const fullName = editedName ?? user?.full_name ?? "";
  const [newOrgName, setNewOrgName] = useState("");
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const { data: orgs } = useQuery({
    queryKey: ["organizations"],
    queryFn: apiClient.listOrganizations,
  });

  const updateProfileMut = useMutation({
    mutationFn: apiClient.updateMe,
    onSuccess: (updated) => {
      setUser(updated);
      setSavedMsg("Saved");
      setTimeout(() => setSavedMsg(null), 2000);
    },
  });

  const createOrgMut = useMutation({
    mutationFn: apiClient.createOrganization,
    onSuccess: () => {
      setNewOrgName("");
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
    },
  });

  const handleProfileSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    updateProfileMut.mutate(fullName.trim());
  };

  const handleCreateOrg = (e: FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    createOrgMut.mutate(newOrgName.trim());
  };

  return (
    <AppShell>
      <PageHeader title="Settings" />

      <div className="panel divide-y divide-line">
        <section className="grid gap-x-8 gap-y-6 p-5 lg:grid-cols-12 lg:p-8">
          <div className="lg:col-span-4">
            <h2 className="text-base font-medium">Account</h2>
            <p className="mt-1 text-sm text-fg-2">Your name as other members see it</p>
          </div>
          <form onSubmit={handleProfileSubmit} className="max-w-[560px] space-y-5 text-sm lg:col-span-8">
            <div>
              <label htmlFor="profileEmail" className="mb-1.5 block text-fg-2">
                Email
              </label>
              <input id="profileEmail" disabled value={user?.email ?? ""} className="field" />
            </div>
            <div>
              <label htmlFor="profileName" className="mb-1.5 block text-fg-2">
                Full name
              </label>
              <input
                id="profileName"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="field"
              />
            </div>
            <div className="flex items-center gap-4">
              <button type="submit" disabled={updateProfileMut.isPending} className="btn btn-primary">
                Save name
              </button>
              <span role="status" className="text-good">
                {savedMsg}
              </span>
            </div>
          </form>
        </section>

        <section className="grid gap-x-8 gap-y-6 p-5 lg:grid-cols-12 lg:p-8">
          <div className="lg:col-span-4">
            <h2 className="text-base font-medium">Organizations</h2>
            <p className="mt-1 text-sm text-fg-2">Projects and members belong to an organization</p>
          </div>
          <div className="max-w-[560px] text-sm lg:col-span-8">
            <ul className="border-b border-line">
              {orgs?.map((org) => (
                <li
                  key={org.id}
                  className="flex h-11 items-center gap-3 border-t border-line first:border-t-0"
                >
                  <span className="truncate">{org.name}</span>
                  <span className="truncate font-mono text-xs text-fg-3">{org.slug}</span>
                  <span className="ml-auto text-fg-2">{org.role}</span>
                </li>
              ))}
            </ul>
            <form onSubmit={handleCreateOrg} className="mt-5 flex gap-2">
              <input
                value={newOrgName}
                onChange={(e) => setNewOrgName(e.target.value)}
                placeholder="New organization name"
                aria-label="New organization name"
                className="field"
              />
              <button type="submit" disabled={createOrgMut.isPending} className="btn btn-secondary">
                Create organization
              </button>
            </form>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
