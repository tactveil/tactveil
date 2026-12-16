"use client";
import { useRef } from "react";
import { gsap, useGSAP } from "../motion/gsap";

export interface Stat {
  value: number;
  decimals: number;
  unit: string;
  label: string;
}

/** Measured numbers. Rendered final on the server; counted up once when scrolled into view. */
export function Stats({ stats, note }: { stats: Stat[]; note: string }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.utils.toArray<HTMLElement>("[data-count]").forEach((el, i) => {
          const s = stats[i];
          const counter = { v: 0 };
          const render = () => (el.textContent = counter.v.toLocaleString("en-US", { minimumFractionDigits: s.decimals, maximumFractionDigits: s.decimals }));
          render();
          gsap.to(counter, {
            v: s.value,
            duration: 1.6,
            ease: "expo.out",
            onUpdate: render,
            scrollTrigger: { trigger: root.current, start: "top 80%", once: true },
          });
        });
      });
    },
    { scope: root },
  );
  const fmt = (s: Stat) => s.value.toLocaleString("en-US", { minimumFractionDigits: s.decimals, maximumFractionDigits: s.decimals });
  return (
    <div ref={root}>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col justify-between gap-6 bg-obsidian p-6 sm:p-7">
            <dt className="order-2 text-sm text-slate">{s.label}</dt>
            <dd className="order-1 flex items-baseline gap-1.5">
              <span data-count className="text-[clamp(2rem,3.1vw,2.9rem)] font-semibold tabular-nums tracking-[-0.04em] text-ink">
                {fmt(s)}
              </span>
              <span className="text-base text-lavender">{s.unit}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-slate">{note}</p>
    </div>
  );
}
