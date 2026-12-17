"use client";

import { useState } from "react";
import { Check, ChevronDown, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

export function JsonInspector({
  value,
  title = "FHIR JSON",
  defaultOpen = false,
  className,
}: {
  value: unknown;
  title?: string;
  defaultOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [copied, setCopied] = useState(false);
  const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <div className={cn("rounded-xl border border-line/[0.08] bg-ink/40", className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left"
      >
        <span className="inline-flex items-center gap-2 text-xs font-medium text-sub">
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
          {title}
        </span>
        <span className="text-[11px] text-muted">{open ? "Hide" : "Inspect"}</span>
      </button>
      {open ? (
        <div className="relative border-t border-line/[0.07]">
          <button
            type="button"
            onClick={copy}
            aria-label="Copy JSON"
            className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md border border-line/[0.1] bg-surface/80 px-2 py-1 text-[10px] text-sub transition hover:text-fg"
          >
            {copied ? <Check className="h-3 w-3 text-mint" /> : <Copy className="h-3 w-3" />}
            {copied ? "Copied" : "Copy"}
          </button>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all px-3.5 py-3 pr-16 font-mono text-[11px] leading-relaxed text-sub">
            {text}
          </pre>
        </div>
      ) : null}
    </div>
  );
}
