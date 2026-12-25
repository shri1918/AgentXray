"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthField, AuthLayout, FormError } from "@/components/site/AuthLayout";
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
      setError(err instanceof ApiClientError ? err.message : "Could not create the account. Check that the backend is running.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      intro="This also sets up your first organization, where projects and API keys live"
    >
      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        {error && <FormError>{error}</FormError>}

        <AuthField id="fullName" label="Full name">
          <input
            id="fullName"
            autoComplete="name"
            required
            placeholder="Ada Lovelace"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="field field-lg"
          />
        </AuthField>

        <AuthField id="orgName" label="Organization name" hint="Optional">
          <input
            id="orgName"
            autoComplete="organization"
            placeholder="Acme AI Lab"
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            className="field field-lg"
          />
        </AuthField>

        <AuthField id="regEmail" label="Email">
          <input
            id="regEmail"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field field-lg"
          />
        </AuthField>

        <AuthField id="regPassword" label="Password" hint="At least 8 characters">
          <input
            id="regPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="field field-lg"
          />
        </AuthField>

        <button type="submit" disabled={loading} className="btn btn-lg btn-primary w-full">
          {loading ? "Creating account" : "Create account"}
        </button>
      </form>

      <p className="mt-6 text-sm text-fg-2">
        Already registered?{" "}
        <Link href="/login" className="link">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
