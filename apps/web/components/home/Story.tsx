"use client";
import { useRef } from "react";
import { gsap, useGSAP } from "../motion/gsap";
import { ridgePaths } from "../ridge";

const STEPS = [
  {
    title: "Touch.",
    body: "Face ID, Touch ID, Windows Hello or a security key checks the person on their own device. The biometric never leaves it: not to your servers, not to ours.",
  },
  {
    title: "Sign.",
    body: "The device signs a digest of exactly what was approved: this withdrawal, this amount, this destination. Change one byte and the signature no longer matches.",
  },
  {
    title: "Seal.",
    body: "Tactveil seals the approval twice, with Ed25519 and post-quantum ML-DSA-65. Your server accepts it only when both signatures verify.",
  },
  {
    title: "Spend.",
    body: "Consume each approval once on your server. The Solana verifier checks Ed25519 and rejects replays in local validator tests. Mainnet issuer setup is pending.",
  },
];

const DIGEST = "a2c1f8a1ac949a2d56fe4d9354fd229d074f3e38034a40f7e615031a908c453b";
const LINES = DIGEST.match(/.{16}/g) ?? [];

export function Story() {
  const root = useRef<HTMLElement>(null);
  const paths = ridgePaths(DIGEST, { rings: 14, size: 400 });

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add({ motion: "(prefers-reduced-motion: no-preference)", desktop: "(min-width: 1024px)" }, (ctx) => {
        if (!ctx.conditions?.motion) return;
        // On small screens the captions share one grid cell, so inactive ones are hidden rather than dimmed.
        const dim = ctx.conditions.desktop ? 0.6 : 0;
        const q = gsap.utils.selector(root);
        const captions = q("[data-step]");
        gsap.set(root.current, { attr: { "data-animated": "true" } });
        gsap.set(captions, { autoAlpha: (i: number) => (i === 0 ? 1 : dim) });
        gsap.set(q(".s-ridge"), { autoAlpha: 1, scale: 1 });
        gsap.set(q(".s-ridge path"), { drawSVG: "0%" });
        gsap.set(q(".s-digest"), { autoAlpha: 0 });
        gsap.set(q(".s-row"), { autoAlpha: 0, y: 14 });
        gsap.set(q(".s-bar"), { scaleX: 0 });
        gsap.set(q(".s-ok"), { autoAlpha: 0 });
        gsap.set(q(".s-stamp"), { autoAlpha: 0, scale: 1.5, rotate: -16 });
        gsap.set(q(".s-replay"), { autoAlpha: 0 });
        gsap.set(q(".s-strike"), { scaleX: 0 });
        gsap.set(q(".s-progress"), { scaleY: 0 });

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: q(".s-pin")[0], start: "top top", end: "+=320%", pin: true, scrub: 0.8, anticipatePin: 1 },
        });
        const focus = (i: number, at: number) => {
          captions.forEach((c, j) => tl.to(c, { autoAlpha: j === i ? 1 : dim, duration: 0.25 }, at));
        };

        tl.to(q(".s-progress"), { scaleY: 1, duration: 4 }, 0);
        // 1. Touch: the ridges draw in, inner to outer.
        tl.to(q(".s-ridge path"), { drawSVG: "100%", duration: 0.7, stagger: 0.02 }, 0);
        // 2. Sign: the ridges recede and the digest resolves.
        focus(1, 1);
        tl.to(q(".s-ridge"), { autoAlpha: 0.12, scale: 0.82, duration: 0.5 }, 1);
        tl.to(q(".s-digest"), { autoAlpha: 1, duration: 0.2 }, 1.1);
        q(".s-line").forEach((el, i) => {
          tl.fromTo(el, { scrambleText: { text: " " } }, { scrambleText: { text: LINES[i], chars: "0123456789abcdef", speed: 0.6 }, duration: 0.35 }, 1.15 + i * 0.12);
        });
        // 3. Seal: the token assembles and both signatures check.
        focus(2, 2);
        tl.to(q(".s-digest"), { autoAlpha: 0, y: -30, duration: 0.3 }, 2);
        tl.to(q(".s-row"), { autoAlpha: 1, y: 0, duration: 0.3, stagger: 0.08 }, 2.1);
        tl.to(q(".s-bar"), { scaleX: 1, duration: 0.35, stagger: 0.15, ease: "power2.out" }, 2.45);
        tl.to(q(".s-ok"), { autoAlpha: 1, duration: 0.1, stagger: 0.15 }, 2.8);
        // 4. Spend: stamped once; the replay is struck out.
        focus(3, 3);
        tl.to(q(".s-stamp"), { autoAlpha: 1, scale: 1, rotate: -8, duration: 0.3, ease: "back.out(2)" }, 3.05);
        tl.to(q(".s-replay"), { autoAlpha: 1, duration: 0.2 }, 3.35);
        tl.to(q(".s-strike"), { scaleX: 1, duration: 0.3 }, 3.55);
        tl.to({}, { duration: 0.15 });
      });
    },
    { scope: root },
  );

  return (
    <section ref={root} aria-labelledby="story-h" className="group relative">
      <div className="s-pin relative flex min-h-[100svh] items-center">
        <div className="mx-auto grid w-full max-w-6xl gap-x-16 gap-y-8 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_1.05fr] lg:grid-rows-[auto_1fr] lg:items-center lg:py-24">
          <h2 id="story-h" className="headline max-w-md self-end text-[clamp(1.9rem,3.6vw,3rem)] lg:col-start-1 lg:row-start-1">
            What happens after one touch
          </h2>
          <div className="lg:col-start-1 lg:row-start-2 lg:self-start">
            <div className="relative flex gap-6 lg:mt-2">
              <div aria-hidden className="relative hidden w-px shrink-0 bg-line sm:block">
                <div className="s-progress absolute inset-0 origin-top bg-lavender" />
              </div>
              <ol className="grid gap-7 group-data-[animated=true]:max-lg:[&>li]:[grid-area:1/1]">
                {STEPS.map((s) => (
                  <li key={s.title} data-step>
                    <h3 className="text-[clamp(1.4rem,2.4vw,2rem)] font-semibold tracking-[-0.02em]">{s.title}</h3>
                    <p className="mt-2 max-w-md text-silver">{s.body}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div aria-hidden className="row-start-2 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <div className="panel relative mx-auto aspect-square w-full max-w-[min(30rem,46svh)] overflow-hidden lg:max-w-[30rem]">
              <div className="absolute inset-0 bg-[radial-gradient(55%_55%_at_50%_50%,rgb(111_124_240/0.18),transparent_70%)]" />
              <svg viewBox="0 0 400 400" className="s-ridge absolute inset-[10%] h-[80%] w-[80%] text-lavender opacity-15" fill="none">
                {paths.map((p, i) => (
                  <path key={i} d={p.d} stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" opacity={p.opacity} />
                ))}
              </svg>

              <div className="s-digest absolute inset-0 flex flex-col items-center justify-center opacity-0">
                <p className="text-xs text-slate">SHA-256 of the approved action</p>
                <div className="mt-3 font-mono text-[clamp(0.95rem,2.2vw,1.35rem)] leading-relaxed tracking-[0.08em] text-ink">
                  {LINES.map((l, i) => (
                    <div key={i} className="s-line h-[1.6em]">{l}</div>
                  ))}
                </div>
              </div>

              <div className="absolute inset-0 flex items-center justify-center p-[8%]">
                <div className="w-full max-w-[22rem] space-y-2.5 text-sm">
                  <div className="s-row flex items-center justify-between rounded-lg border border-line bg-obsidian/90 px-3.5 py-2.5">
                    <span className="text-slate">action</span>
                    <span className="font-mono text-ink">withdraw</span>
                  </div>
                  <div className="s-row flex items-center justify-between rounded-lg border border-line bg-obsidian/90 px-3.5 py-2.5">
                    <span className="text-slate">payload</span>
                    <span className="font-mono text-ink">250 USDC</span>
                  </div>
                  <div className="s-row flex items-center justify-between rounded-lg border border-line bg-obsidian/90 px-3.5 py-2.5">
                    <span className="text-slate">digest</span>
                    <span className="font-mono text-ink">{DIGEST.slice(0, 12)}…</span>
                  </div>
                  {["Ed25519", "ML-DSA-65"].map((alg) => (
                    <div key={alg} className="s-row rounded-lg border border-line bg-obsidian/90 px-3.5 py-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-ink">{alg}</span>
                        <span className="s-ok text-lavender">signature checks</span>
                      </div>
                      <div className="mt-2 h-1 overflow-hidden rounded-full bg-line">
                        <div className="s-bar h-full origin-left rounded-full bg-gradient-to-r from-lavender-deep to-ice" />
                      </div>
                    </div>
                  ))}
                  <div className="s-replay relative mt-4 px-1 text-slate">
                    Same token, second time: rejected
                    <span className="s-strike absolute left-0 right-0 top-1/2 h-px origin-left bg-slate" />
                  </div>
                </div>
              </div>

              <div className="s-stamp absolute right-[7%] top-[7%] -rotate-[8deg] rounded-md border-2 border-lavender px-3 py-1 text-sm font-semibold tracking-wide text-lavender">
                Spent once
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
