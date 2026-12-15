"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { apiClient } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { user, setUser } = useAuthStore();
  const [fullName, setFullName] = useState(user?.full_name ?? "");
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
      setSavedMsg("Profile saved.");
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
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-5">
          <h1 className="text-sm font-semibold text-slate-100">Account Settings</h1>
          <form onSubmit={handleProfileSubmit} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs text-slate-400">Email</label>
              <input
                disabled
                value={user?.email ?? ""}
                className="mt-1 w-full rounded border border-slate-800 bg-[#060F20] px-3 py-1.5 font-mono text-xs text-slate-400"
              />
            </div>
            <div>
              <label htmlFor="profileName" className="block text-xs text-slate-300">
                Full Name
              </label>
              <input
                id="profileName"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-[#060F20] px-3 py-1.5 text-xs text-slate-100 focus:border-teal-400 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="rounded bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400"
              >
                Update Profile
              </button>
              {savedMsg && <span className="text-xs text-teal-300">{savedMsg}</span>}
            </div>
          </form>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0A1730] p-5">
          <h2 className="text-sm font-semibold text-slate-100">Organizations</h2>
          <form onSubmit={handleCreateOrg} className="mt-3 flex gap-2">
            <input
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="New organization name"
              className="flex-1 rounded border border-slate-700 bg-[#060F20] px-3 py-1.5 text-xs text-slate-100 focus:border-teal-400 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400"
            >
              Create Org
            </button>
          </form>

          <div className="mt-4 space-y-2">
            {orgs?.map((org) => (
              <div
                key={org.id}
                className="flex items-center justify-between rounded border border-slate-800 bg-[#071124] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-medium text-slate-100">{org.name}</span>
                  <span className="ml-2 font-mono text-[11px] text-slate-400">
                    /{org.slug}
                  </span>
                </div>
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] uppercase text-teal-300">
                  {org.role}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
