"use client";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { useGSAP } from "@gsap/react";

// GSAP is free for commercial use under its Standard License (gsap.com/standard-license).
gsap.registerPlugin(ScrollTrigger, SplitText, ScrambleTextPlugin, DrawSVGPlugin, useGSAP);

import { REDUCED } from "./reduced";

export { REDUCED };
export const prefersReducedMotion = (): boolean => typeof window !== "undefined" && window.matchMedia(REDUCED).matches;

export { gsap, ScrollTrigger, SplitText, useGSAP };
