"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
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
    <div className="flex min-h-screen items-center justify-center bg-[#e7d7ba] px-4 text-[#1b274a]">
      <div className="w-full max-w-md rounded-2xl border border-[#1b274a]/20 bg-[#fbf6ec] p-6 shadow-lg">
        <h1 className="text-base font-bold text-[#1b274a]">Reset Password</h1>
        <p className="mt-1 text-xs text-[#1b274a]/70">
          Enter your email to request a password reset for this AgentXray deployment.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {message && (
            <div className="rounded-lg border border-[#f38c2b]/40 bg-[#f38c2b]/15 p-3 text-xs font-medium text-[#1b274a]">
              {message}
            </div>
          )}

          <div>
            <label htmlFor="fpEmail" className="block text-xs font-semibold text-[#1b274a]">
              Email
            </label>
            <input
              id="fpEmail"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1b274a]/25 bg-white px-3 py-2 text-sm text-[#1b274a] focus:border-[#f38c2b] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#f38c2b] px-4 py-2 text-sm font-bold text-[#1b274a] hover:bg-[#df7a1a] disabled:opacity-50"
          >
            {loading ? "Submitting..." : "Send Reset Instructions"}
          </button>
        </form>

        <div className="mt-4 text-center text-xs">
          <Link href="/login" className="font-semibold text-[#f38c2b] hover:underline">
            Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}
