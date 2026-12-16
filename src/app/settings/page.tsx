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
        <div className="rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-5 shadow-sm">
          <h1 className="text-sm font-bold text-[#1b274a]">Account Settings</h1>
          <form onSubmit={handleProfileSubmit} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-[#1b274a]/70">Email</label>
              <input
                disabled
                value={user?.email ?? ""}
                className="mt-1 w-full rounded-lg border border-[#1b274a]/15 bg-[#e7d7ba]/60 px-3 py-1.5 font-mono text-xs text-[#1b274a]/70"
              />
            </div>
            <div>
              <label htmlFor="profileName" className="block text-xs font-semibold text-[#1b274a]">
                Full Name
              </label>
              <input
                id="profileName"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#1b274a]/20 bg-white px-3 py-1.5 text-xs text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                className="rounded-lg bg-[#f38c2b] px-3 py-1.5 text-xs font-bold text-[#1b274a] hover:bg-[#df7a1a]"
              >
                Update Profile
              </button>
              {savedMsg && <span className="text-xs font-semibold text-emerald-700">{savedMsg}</span>}
            </div>
          </form>
        </div>

        <div className="rounded-xl border border-[#1b274a]/15 bg-[#fbf6ec] p-5 shadow-sm">
          <h2 className="text-sm font-bold text-[#1b274a]">Organizations</h2>
          <form onSubmit={handleCreateOrg} className="mt-3 flex gap-2">
            <input
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              placeholder="New organization name"
              className="flex-1 rounded-lg border border-[#1b274a]/20 bg-white px-3 py-1.5 text-xs text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#f38c2b] px-3 py-1.5 text-xs font-bold text-[#1b274a] hover:bg-[#df7a1a]"
            >
              Create Org
            </button>
          </form>

          <div className="mt-4 space-y-2">
            {orgs?.map((org) => (
              <div
                key={org.id}
                className="flex items-center justify-between rounded-lg border border-[#1b274a]/15 bg-[#f5ebd8] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-bold text-[#1b274a]">{org.name}</span>
                  <span className="ml-2 font-mono text-[11px] text-[#1b274a]/65">
                    /{org.slug}
                  </span>
                </div>
                <span className="rounded bg-[#1b274a] px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-[#f38c2b]">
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
