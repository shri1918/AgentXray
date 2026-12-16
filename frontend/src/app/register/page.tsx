"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { BrandLogo } from "@/components/ui/BrandLogo";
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
    <div className="flex min-h-screen items-center justify-center bg-[#e7d7ba] px-4 text-[#1b274a]">
      <div className="w-full max-w-md rounded-2xl border border-[#1b274a]/20 bg-[#fbf6ec] p-6 shadow-lg">
        <div className="mb-4 flex items-center justify-between">
          <BrandLogo href="/" />
          <Link href="/docs" className="text-xs font-semibold text-[#f38c2b] hover:underline">
            Docs
          </Link>
        </div>
        <h1 className="text-base font-bold text-[#1b274a]">
          Create your AgentXray account
        </h1>
        <p className="mt-1 text-xs text-[#1b274a]/70">
          Provisions your user account and initial organization workspace.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-600/30 bg-rose-50 p-3 text-xs font-medium text-rose-900">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="fullName" className="block text-xs font-semibold text-[#1b274a]">
              Full Name
            </label>
            <input
              id="fullName"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ada Lovelace"
              className="mt-1 w-full rounded-lg border border-[#1b274a]/25 bg-white px-3 py-2 text-sm text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="orgName" className="block text-xs font-semibold text-[#1b274a]">
              Organization Name
            </label>
            <input
              id="orgName"
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              placeholder="Acme AI Lab"
              className="mt-1 w-full rounded-lg border border-[#1b274a]/25 bg-white px-3 py-2 text-sm text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="regEmail" className="block text-xs font-semibold text-[#1b274a]">
              Email
            </label>
            <input
              id="regEmail"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1b274a]/25 bg-white px-3 py-2 text-sm text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="regPassword" className="block text-xs font-semibold text-[#1b274a]">
              Password (min 8 chars)
            </label>
            <input
              id="regPassword"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1b274a]/25 bg-white px-3 py-2 text-sm text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#f38c2b] px-4 py-2 text-sm font-bold text-[#1b274a] shadow-sm transition hover:bg-[#df7a1a] disabled:opacity-50"
          >
            {loading ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <div className="mt-4 text-center text-xs text-[#1b274a]/75">
          Already registered?{" "}
          <Link href="/login" className="font-semibold text-[#f38c2b] hover:underline">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
