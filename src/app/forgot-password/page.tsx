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
    <div className="flex min-h-screen items-center justify-center bg-[#060F20] px-4">
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0A1730] p-6">
        <h1 className="text-base font-semibold text-slate-100">
          Reset Password
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Enter your email to request a password reset for this AgentXray deployment.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {message && (
            <div className="rounded-md border border-teal-500/40 bg-teal-500/10 p-3 text-xs text-teal-200">
              {message}
            </div>
          )}

          <div>
            <label htmlFor="fpEmail" className="block text-xs font-medium text-slate-300">
              Email
            </label>
            <input
              id="fpEmail"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-700 bg-[#060F20] px-3 py-2 text-sm text-slate-100 focus:border-teal-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-50"
          >
            {loading ? "Submitting..." : "Send Reset Instructions"}
          </button>
        </form>

        <div className="mt-4 text-center text-xs text-slate-400">
          <Link href="/login" className="text-teal-300 hover:text-teal-200">
            Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}
