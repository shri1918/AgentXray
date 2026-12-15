"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function CodeBlock({
  code,
  title,
  language,
}: {
  code: string;
  title?: string;
  language?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API unavailable in non-HTTPS/test contexts
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-slate-800/90 bg-[#050C1B] shadow-inner">
      {(title || language) && (
        <div className="flex items-center justify-between border-b border-slate-800/80 bg-[#081327] px-3.5 py-2">
          <div className="flex items-center gap-2">
            {title && (
              <span className="text-xs font-medium text-slate-200">{title}</span>
            )}
            {language && (
              <span className="rounded border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] uppercase text-teal-300">
                {language}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded border border-slate-700/80 bg-slate-900/70 px-2 py-1 text-[11px] text-slate-300 transition hover:border-teal-500/50 hover:text-teal-200"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-teal-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy
              </>
            )}
          </button>
        </div>
      )}
      <pre className="overflow-x-auto p-3.5 font-mono text-[11.5px] leading-relaxed text-slate-200">
        <code>{code}</code>
      </pre>
    </div>
  );
}
