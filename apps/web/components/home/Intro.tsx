"use client";
import { useRef, type ReactNode } from "react";
import { gsap, SplitText, useGSAP } from "../motion/gsap";

/**
 * The page-load sequence: the headline rises line by line, then the rest of [data-intro] follows.
 * Elements start hidden in CSS (globals.css) with a no-script fallback.
 */
export function Intro({ children, className }: { children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const items = gsap.utils.toArray<HTMLElement>("[data-intro]");
        gsap.set(items, { opacity: 1, animation: "none" });
        const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
        const heading = root.current?.querySelector("[data-split]");
        if (heading) {
          const split = SplitText.create(heading, { type: "lines", mask: "lines", linesClass: "pb-[0.08em]" });
          tl.from(split.lines, { yPercent: 110, duration: 1.3, stagger: 0.09 });
        }
        tl.from(items.filter((i) => !i.hasAttribute("data-split")), { y: 24, autoAlpha: 0, duration: 1.1, stagger: 0.08 }, "-=0.95");
      });
      mm.add("(prefers-reduced-motion: reduce)", () => {
        gsap.set("[data-intro]", { opacity: 1, animation: "none" });
      });
    },
    { scope: root },
  );
  return (
    <div ref={root} className={className}>
      {children}
    </div>
  );
}
