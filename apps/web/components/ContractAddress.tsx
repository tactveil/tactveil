"use client";
import { useState } from "react";

/** Tactveil token contract address (Solana mint). */
export const TOKEN_CA = "2DB8Mn2pyFwh8D2Gynqz8r1PypnLmymTVJtp9dh1pump";
const SHORT = `${TOKEN_CA.slice(0, 4)}…${TOKEN_CA.slice(-4)}`;

function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(TOKEN_CA);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked (permissions, insecure context); the address stays visible to copy by hand.
    }
  };
  return { copied, copy };
}

const CopyIcon = () => (
  <svg aria-hidden width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
  </svg>
);

/** Compact pill for the header: CA 2DB8…pump, click to copy. */
export function ContractPill() {
  const { copied, copy } = useCopy();
  return (
    <button
      type="button"
      onClick={copy}
      title={TOKEN_CA}
      aria-label={`Copy contract address ${TOKEN_CA}`}
      className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line px-3 py-1.5 font-mono text-xs text-silver transition-colors hover:border-line-strong hover:text-ink"
    >
      <span className="text-slate">CA</span>
      <span>{copied ? "Copied" : SHORT}</span>
      <CopyIcon />
    </button>
  );
}

/** Full address for the footer bar, click to copy. */
export function ContractFull() {
  const { copied, copy } = useCopy();
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy contract address ${TOKEN_CA}`}
      className="flex min-w-0 items-center gap-2 font-mono text-xs text-slate transition-colors hover:text-ink"
    >
      <span>CA:</span>
      <span className="break-all text-silver">{TOKEN_CA}</span>
      <CopyIcon />
      {copied && <span className="text-lavender">Copied</span>}
    </button>
  );
}
