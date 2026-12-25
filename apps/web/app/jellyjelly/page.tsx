import type { Metadata } from "next";
import { PageGlow } from "@/components/Site";
import { demoProject } from "@/lib/developer";
import { PlaygroundProvider } from "@/components/playground/context";
import { PasskeyDemo } from "@/components/playground/AuthDemos";
import { JellyDemo } from "@/components/playground/JellyDemo";

export const metadata: Metadata = {
  title: "Tactveil × JellyJelly",
  description: "Tip a creator on a live JellyJelly post. Your passkey approves that one exact tip, and it works once.",
  alternates: { canonical: "/jellyjelly" },
};
export const dynamic = "force-dynamic";

const STEPS = [
  { id: "passkey", title: "1. Create a passkey", body: "A temporary passkey on this device. Playground accounts are deleted after 24 hours.", C: PasskeyDemo },
  { id: "tip", title: "2. Approve a tip", body: "Pick a live JellyJelly post. The backend checks the tip against the real post, then accepts your approval once. Demo mode: no funds move.", C: JellyDemo },
] as const;

export default async function JellyJellyPage() {
  const { publishableKey } = await demoProject();
  return (
    <PlaygroundProvider publishableKey={publishableKey}>
      <div className="relative">
        <PageGlow />
        <div className="relative mx-auto max-w-4xl px-5 pt-36 sm:px-8 sm:pt-44">
          <h1 className="headline text-[clamp(2.5rem,6vw,4.2rem)]">Passkey-approved tips on JellyJelly</h1>
          <p className="lede measure mt-6">Every tip asks for a passkey, covers one exact amount and recipient, and can be used once. Replays and edits are rejected.</p>
          <div className="mt-14 divide-y divide-line">
            {STEPS.map(({ id, title, body, C }) => (
              <section key={id} id={id} aria-labelledby={`${id}-h`} className="py-10 first:pt-0">
                <h2 id={`${id}-h`} className="text-xl font-semibold tracking-[-0.01em]">{title}</h2>
                <p className="measure mt-2 text-silver">{body}</p>
                <div className="mt-6">
                  <C />
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
    </PlaygroundProvider>
  );
}
