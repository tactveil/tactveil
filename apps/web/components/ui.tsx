import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-lavender text-obsidian hover:bg-ink",
  secondary: "border border-line-strong text-ink hover:border-slate hover:bg-raised",
  ghost: "text-slate hover:text-ink",
  danger: "border border-fail/40 text-fail hover:bg-fail/10",
};

export function Button({ variant = "secondary", className = "", busy, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
      className={`inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    >
      {busy && <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}

/** Verification outcome. Green and red are reserved for real cryptographic results. */
export function Verdict({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <p className={`flex items-start gap-2 text-sm ${ok ? "text-pass" : "text-fail"}`} role="status">
      <span aria-hidden className="mt-[0.45rem] inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      <span>{children}</span>
    </p>
  );
}

export function Ledger({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(7rem,11rem)_1fr] gap-x-4 gap-y-1.5 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-slate">{k}</dt>
          <dd className="min-w-0 break-all font-mono text-[0.8rem] text-silver">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="text-silver">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-xs text-slate">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "w-full rounded-md border border-line-strong bg-obsidian px-3 py-2 text-sm text-ink placeholder:text-slate/70 focus:border-lavender focus:outline-none";

export function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-fail">
      {error}
    </p>
  );
}
