"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthField, AuthLayout, FormError } from "@/components/site/AuthLayout";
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
      setError(err instanceof ApiClientError ? err.message : "Could not sign in. Check that the backend is running.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Sign in" intro="Open your projects, traces and costs">
      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        {error && <FormError>{error}</FormError>}

        <AuthField id="email" label="Email">
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="developer@company.com"
            className="field field-lg"
          />
        </AuthField>

        <AuthField id="password" label="Password">
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="field field-lg"
          />
        </AuthField>

        <button type="submit" disabled={loading} className="btn btn-lg btn-primary w-full">
          {loading ? "Signing in" : "Sign in"}
        </button>
      </form>

      <div className="mt-6 flex justify-between text-sm">
        <Link href="/forgot-password" className="text-fg-2 transition-colors hover:text-fg">
          Forgot password?
        </Link>
        <Link href="/register" className="link">
          Create an account
        </Link>
      </div>
    </AuthLayout>
  );
}
