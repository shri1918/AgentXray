import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Providers } from "@/components/Providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "AgentXray — Chrome DevTools for AI Applications",
  description:
    "Open-source, local-first, real-time visual observability and debugging platform for LLM applications, RAG pipelines, AI agents, and local GPU inference.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#060F20] font-sans antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
