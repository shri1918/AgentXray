"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

const COMMENT = /^\s*(#|\/\/)/;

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
    <div className="film min-w-0 overflow-hidden rounded-xl border border-line bg-card">
      {(title || language) && (
        <div className="flex h-11 items-center gap-3 border-b border-line pl-5 pr-2">
          <span className="min-w-0 flex-1 truncate text-[13px] text-fg-2">
            {title ?? language}
          </span>
          {title && language && (
            <span className="font-mono text-xs text-fg-3">{language}</span>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[13px] text-fg-2 transition-colors hover:bg-raised hover:text-fg"
          >
            {copied ? (
              <Check className="size-4" strokeWidth={1.5} />
            ) : (
              <Copy className="size-4" strokeWidth={1.5} />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
      <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-5 text-fg">
        <code>
          {code.split("\n").map((line, i) => (
            <span key={i} className={COMMENT.test(line) ? "text-fg-3" : undefined}>
              {i > 0 && "\n"}
              {line}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}
