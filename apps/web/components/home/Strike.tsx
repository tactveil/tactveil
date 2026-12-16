"use client";
import { useRef, type ReactNode } from "react";
import { gsap, useGSAP } from "../motion/gsap";

/** Strikes each [data-strike] line through as the list scrolls into view. */
export function Strike({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-strike]", {
          scaleX: 0,
          duration: 0.9,
          ease: "expo.inOut",
          stagger: 0.18,
          scrollTrigger: { trigger: root.current, start: "top 70%", once: true },
        });
      });
    },
    { scope: root },
  );
  return <div ref={root}>{children}</div>;
}
