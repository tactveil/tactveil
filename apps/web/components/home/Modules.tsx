"use client";
import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";

export interface ModuleEntry {
  name: string;
  href: string;
  line: string;
  detail: string;
  crypto: string;
  codeHtml: string;
}

/** Six modules, one panel. Selection follows hover, focus or click; the panel swap answers that choice. */
export function Modules({ modules }: { modules: ModuleEntry[] }) {
  const [active, setActive] = useState(0);
  const m = modules[active];
  return (
    <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
      <div role="tablist" aria-label="Modules" aria-orientation="vertical" className="flex flex-col">
        {modules.map((x, i) => (
          <button
            key={x.name}
            type="button"
            role="tab"
            id={`mod-tab-${i}`}
            aria-selected={i === active}
            aria-controls="mod-panel"
            tabIndex={i === active ? 0 : -1}
            onFocus={() => setActive(i)}
            onClick={() => setActive(i)}
            onKeyDown={(e) => {
              const last = modules.length - 1;
              const moves: Record<string, number> = { ArrowDown: (i + 1) % modules.length, ArrowUp: (i + last) % modules.length, Home: 0, End: last };
              const next = moves[e.key];
              if (next === undefined) return;
              e.preventDefault();
              document.getElementById(`mod-tab-${next}`)?.focus();
            }}
            className="group flex items-baseline gap-5 border-b border-line py-4 text-left first:border-t"
          >
            <span className={`text-[clamp(1.8rem,3.6vw,2.8rem)] font-semibold tracking-[-0.035em] transition-colors duration-300 ${i === active ? "text-ink" : "text-slate/70 group-hover:text-silver"}`}>
              {x.name}
            </span>
            <span className={`hidden text-sm transition-colors duration-300 sm:block ${i === active ? "text-silver" : "text-slate"}`}>{x.line}</span>
          </button>
        ))}
      </div>
      <div id="mod-panel" role="tabpanel" aria-labelledby={`mod-tab-${active}`} className="panel min-w-0 p-6 sm:p-8 lg:sticky lg:top-28 lg:self-start">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={m.name} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}>
            <p className="text-xl font-semibold tracking-[-0.02em] text-ink">{m.line}</p>
            <p className="mt-3 text-silver">{m.detail}</p>
            <p className="mt-4 text-sm text-slate">{m.crypto}</p>
            <pre tabIndex={0} aria-label={`${m.name} code example`} className="sh mt-6 overflow-x-auto rounded-xl border border-line bg-obsidian p-4 font-mono text-[0.78rem] leading-relaxed">
              <code dangerouslySetInnerHTML={{ __html: m.codeHtml }} />
            </pre>
            <Link href={m.href} className="mt-6 inline-flex text-sm font-medium text-lavender underline decoration-lavender/40 underline-offset-4 hover:decoration-lavender">
              How {m.name} works
            </Link>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
