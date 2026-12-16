"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ApiClientError, apiClient } from "@/services/api";
import { useAuthStore } from "@/stores/authStore";

export default function LoginPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiClient.login({ email, password });
      setSession({
        accessToken: res.access_token,
        refreshToken: res.refresh_token,
        user: res.user,
      });
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Login failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#e7d7ba] px-4 text-[#1b274a]">
      <div className="w-full max-w-md rounded-2xl border border-[#1b274a]/20 bg-[#fbf6ec] p-6 shadow-lg">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1b274a] font-mono text-xs font-bold text-[#f38c2b]">
              AX
            </span>
            <div>
              <h1 className="text-base font-bold text-[#1b274a]">
                Sign in to AgentXray
              </h1>
              <p className="text-xs text-[#1b274a]/70">
                Real-time AI observability platform
              </p>
            </div>
          </Link>
          <Link href="/docs" className="text-xs font-semibold text-[#f38c2b] hover:underline">
            Docs
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-600/30 bg-rose-50 p-3 text-xs font-medium text-rose-900">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="email" className="block text-xs font-semibold text-[#1b274a]">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="developer@company.com"
              className="mt-1 w-full rounded-lg border border-[#1b274a]/25 bg-white px-3 py-2 text-sm text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-semibold text-[#1b274a]">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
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
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="mt-4 flex items-center justify-between text-xs text-[#1b274a]/75">
          <Link href="/forgot-password" className="hover:text-[#1b274a] hover:underline">
            Forgot password?
          </Link>
          <Link href="/register" className="font-semibold text-[#f38c2b] hover:underline">
            Create an account
          </Link>
        </div>
      </div>
    </div>
  );
}
