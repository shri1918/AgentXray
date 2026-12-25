"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthField, AuthLayout } from "@/components/site/AuthLayout";
import { apiClient } from "@/services/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiClient.forgotPassword(email);
      setMessage(res.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      intro="Enter your email to request a reset for this AgentXray deployment"
    >
      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        {message && (
          <div role="status" className="rounded-lg bg-raised px-4 py-3 text-sm">
            {message}
          </div>
        )}

        <AuthField id="fpEmail" label="Email">
          <input
            id="fpEmail"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field field-lg"
          />
        </AuthField>

        <button type="submit" disabled={loading} className="btn btn-lg btn-primary w-full">
          {loading ? "Sending" : "Send reset instructions"}
        </button>
      </form>

      <p className="mt-6 text-sm">
        <Link href="/login" className="link">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
