import type { ReactNode } from "react";
import { RidgeMark, BRAND_DIGEST } from "./RidgeMark";
import { VeilBackdrop } from "./motion/Shaders";

const POINTS = [
  "No password or email: your account is a passkey.",
  "Your private key never leaves your device.",
  "Every module and all the cryptography, free to start.",
];

/** Split layout for sign-in and sign-up: the veil on one side, the form on the other. */
export function AuthShell({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <div className="grid min-h-[100svh] lg:grid-cols-2">
      <div className="relative isolate hidden overflow-hidden lg:block">
        <VeilBackdrop className="absolute inset-0 -z-10" minWidth={1024} />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-obsidian via-obsidian/30 to-transparent" />
        <div className="flex h-full flex-col justify-end p-14 pb-16">
          <RidgeMark digest={BRAND_DIGEST} size={400} rings={14} strokeWidth={1.6} className="mb-auto mt-28 h-64 w-64 text-lavender/80" />
          <p className="headline max-w-md text-[2.4rem]">One touch, and you&apos;re in.</p>
          <ul className="mt-6 space-y-2.5 text-silver">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-3">
                <span aria-hidden className="mt-[0.6rem] h-1 w-3 shrink-0 rounded-full bg-lavender" />
                {p}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flex items-center justify-center px-5 pb-16 pt-32 sm:px-8">
        <div className="w-full max-w-sm">
          <h1 className="headline text-[2.2rem]">{title}</h1>
          <p className="mb-9 mt-3 text-silver">{lead}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
