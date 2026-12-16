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
      // Clipboard API unavailable
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-[#1b274a]/20 bg-[#1b274a] shadow-sm">
      {(title || language) && (
        <div className="flex items-center justify-between border-b border-white/10 bg-[#141e3b] px-3.5 py-2">
          <div className="flex items-center gap-2">
            {title && (
              <span className="text-xs font-medium text-[#f5ebd8]">{title}</span>
            )}
            {language && (
              <span className="rounded bg-[#f38c2b] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#1b274a]">
                {language}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2 py-1 text-[11px] font-medium text-[#e7d7ba] transition hover:border-[#f38c2b] hover:text-[#f38c2b]"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[#f38c2b]" />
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
      <pre className="overflow-x-auto p-3.5 font-mono text-[11.5px] leading-relaxed text-[#f5ebd8]">
        <code>{code}</code>
      </pre>
    </div>
  );
}
