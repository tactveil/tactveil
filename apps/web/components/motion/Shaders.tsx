"use client";
import { useEffect, useState } from "react";
import { MeshGradient, SmokeRing } from "@paper-design/shaders-react";
import { REDUCED } from "./reduced";

function useMedia(query: string, initial = false): boolean {
  const [matches, setMatches] = useState(initial);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);
  return matches;
}

const useReducedMotion = () => useMedia(REDUCED);

/** Hero backdrop: a slow WebGL mesh in the brand's obsidian and lavender (Paper Shaders, Apache-2.0). */
export function VeilBackdrop({ className = "", minWidth }: { className?: string; minWidth?: number }) {
  const reduced = useReducedMotion();
  // When a minimum width is given, smaller screens get no WebGL context at all.
  const wideEnough = useMedia(minWidth ? `(min-width: ${minWidth}px)` : "all", !minWidth);
  if (!wideEnough) return null;
  return (
    <MeshGradient
      aria-hidden
      className={className}
      colors={["#080a0f", "#151a35", "#2c3270", "#0c0f1c", "#4c56b8"]}
      distortion={0.85}
      swirl={0.35}
      grainMixer={0}
      grainOverlay={0.18}
      speed={reduced ? 0 : 0.22}
      style={{ width: "100%", height: "100%" }}
    />
  );
}

/** Closing call to action: a smoke ring, the seal motif. */
export function SealRing({ className = "" }: { className?: string }) {
  const reduced = useReducedMotion();
  return (
    <SmokeRing
      aria-hidden
      className={className}
      colorBack="#080a0f"
      colors={["#a7b2ff", "#6f7cf0", "#9fdcff"]}
      noiseScale={2.6}
      thickness={0.62}
      radius={0.32}
      innerShape={0.7}
      noiseIterations={8}
      scale={0.9}
      speed={reduced ? 0 : 0.5}
      style={{ width: "100%", height: "100%" }}
    />
  );
}
