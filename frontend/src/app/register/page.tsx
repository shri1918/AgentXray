"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiClientError, apiClient } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

export default function RegisterPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const [fullName, setFullName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiClient.register({
        full_name: fullName,
        organization_name: organizationName || undefined,
        email,
        password,
      });
      setSession({
        accessToken: res.access_token,
        refreshToken: res.refresh_token,
        user: res.user,
      });
      router.push("/projects");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#060F20] px-4">
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0A1730] p-6 shadow-xl">
        <h1 className="text-base font-semibold text-slate-100">
          Create your AgentXray account
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Provisions your user account and initial organization workspace.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-md border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="fullName" className="block text-xs font-medium text-slate-300">
              Full Name
            </label>
            <input
              id="fullName"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ada Lovelace"
              className="mt-1 w-full rounded-md border border-slate-700 bg-[#060F20] px-3 py-2 text-sm text-slate-100 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="orgName" className="block text-xs font-medium text-slate-300">
              Organization Name
            </label>
            <input
              id="orgName"
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              placeholder="Acme AI Lab"
              className="mt-1 w-full rounded-md border border-slate-700 bg-[#060F20] px-3 py-2 text-sm text-slate-100 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="regEmail" className="block text-xs font-medium text-slate-300">
              Email
            </label>
            <input
              id="regEmail"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-700 bg-[#060F20] px-3 py-2 text-sm text-slate-100 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="regPassword" className="block text-xs font-medium text-slate-300">
              Password (min 8 chars)
            </label>
            <input
              id="regPassword"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-700 bg-[#060F20] px-3 py-2 text-sm text-slate-100 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-teal-400 disabled:opacity-50"
          >
            {loading ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <div className="mt-4 text-center text-xs text-slate-400">
          Already registered?{" "}
          <Link href="/login" className="text-teal-300 hover:text-teal-200">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
