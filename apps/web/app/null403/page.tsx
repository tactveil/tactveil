import type { Metadata } from "next";
import { PageGlow } from "@/components/Site";
import { demoProject } from "@/lib/developer";
import { PlaygroundProvider } from "@/components/playground/context";
import { PasskeyDemo } from "@/components/playground/AuthDemos";
import { Null403Demo } from "@/components/playground/Null403Demo";

export const metadata: Metadata = {
  title: "Tactveil × NULL403",
  description: "An AI agent asks through NULL403 for one action its grant does not cover. Your passkey approves that exact request, once.",
  alternates: { canonical: "/null403" },
};
export const dynamic = "force-dynamic";

const STEPS = [
  { id: "passkey", title: "1. Create a passkey", body: "A temporary passkey on this device. Playground accounts are deleted after 24 hours.", C: PasskeyDemo },
  { id: "agent", title: "2. Answer the agent", body: "The agent signs a NULL403 approval request. Your passkey approves that exact request, and only then does the backend sign a one-time NULL403 grant. Replay it or swap the branch, and it is refused.", C: Null403Demo },
] as const;

export default async function Null403Page() {
  const { publishableKey } = await demoProject();
  return (
    <PlaygroundProvider publishableKey={publishableKey}>
      <div className="relative">
        <PageGlow />
        <div className="relative mx-auto max-w-4xl px-5 pt-36 sm:px-8 sm:pt-44">
          <h1 className="headline text-[clamp(2.5rem,6vw,4.2rem)]">Your passkey answers the AI agent</h1>
          <p className="lede measure mt-6">NULL403 limits what an agent may do. When it asks for more, a person decides with a passkey. The answer covers one exact request and works once.</p>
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
