import { SatRushDemo } from "@/components/playground/SatRushDemo";
import type { Metadata } from "next";
import { PageGlow } from "@/components/Site";
import { demoProject } from "@/lib/developer";
import { PlaygroundProvider } from "@/components/playground/context";
import { DeviceDemo, PasskeyDemo, VerifyDemo } from "@/components/playground/AuthDemos";
import { JellyDemo } from "@/components/playground/JellyDemo";
import { Null403Demo } from "@/components/playground/Null403Demo";
import { PqKemDemo, PqSignatureDemo, PrivateDemo, SolanaDemo } from "@/components/playground/CryptoDemos";

export const metadata: Metadata = {
  title: "Playground",
  description: "Run real passkey, action authorization, zero-knowledge, ML-DSA and ML-KEM operations in your browser.",
  alternates: { canonical: "/playground" },
};
export const dynamic = "force-dynamic";

const DEMOS = [
  { id: "passkey", title: "Sign in with a passkey", body: "Registers a temporary passkey on this device and signs you in. Playground accounts are deleted after 24 hours.", C: PasskeyDemo },
  { id: "verify", title: "Approve one exact action", body: "Your passkey approves a specific withdrawal. The backend accepts it once, for that payload only.", C: VerifyDemo },
  { id: "satrush", title: "Tactveil × SatRush: passkey-approved mining", body: "Choose a tile in a live SatRush round. Your passkey approves a simulated 1 USDC deployment once. This unofficial demo sends no transaction and spends no funds.", C: SatRushDemo },
  { id: "jellyjelly", title: "Tactveil × JellyJelly: passkey-approved tips", body: "Tip a creator on a live JellyJelly post. Your passkey approves that one exact tip, and the backend checks it against the real post before accepting it once. Demo mode: no funds move.", C: JellyDemo },
  { id: "null403", title: "Tactveil × NULL403: a passkey answers an AI agent", body: "An AI agent asks, through NULL403, to push to a branch its grant does not cover. Your passkey approves that one signed request, and only then does the backend sign a one-time NULL403 grant for it. Replay it or swap the branch, and it is refused.", C: Null403Demo },
  { id: "device", title: "Device risk, with consent", body: "An optional risk signal from the open-source FingerprintJS library. It can raise a step-up; it can never sign anyone in.", C: DeviceDemo },
  { id: "private", title: "Prove membership without saying who", body: "A real zero-knowledge proof that some enrolled member voted, generated in your browser and checked by the backend.", C: PrivateDemo },
  { id: "ml-dsa", title: "Post-quantum signature", body: "Sign and verify with ML-DSA-65, then change the message and watch verification fail.", C: PqSignatureDemo },
  { id: "ml-kem", title: "Post-quantum key establishment", body: "Encapsulate and decapsulate with ML-KEM-768 using throwaway keys.", C: PqKemDemo },
] as const;

export default async function PlaygroundPage() {
  const { publishableKey } = await demoProject();
  const programId = process.env.NEXT_PUBLIC_TACTVEIL_SOLANA_PROGRAM_ID ?? null;
  return (
    <PlaygroundProvider publishableKey={publishableKey}>
      <div className="relative">
      <PageGlow />
      <div className="relative mx-auto max-w-6xl px-5 pt-36 sm:px-8 sm:pt-44">
        <h1 className="headline text-[clamp(2.5rem,6vw,4.2rem)]">Playground</h1>
        <p className="lede measure mt-6">
          Every result on this page comes from real cryptography, running in your browser and on our server. Break things on purpose: tampered messages and replays are rejected for real.
        </p>
        <div className="mt-14 grid gap-12 lg:grid-cols-[12rem_1fr]">
          <nav aria-label="Demos" className="hidden lg:block">
            <ol className="sticky top-24 space-y-2.5 border-l border-line pl-4 text-sm text-slate">
              {[...DEMOS, ...(programId ? [{ id: "solana", title: "Verify on Solana" }] : [])].map((d, i) => (
                <li key={d.id}>
                  <a href={`#${d.id}`} className="hover:text-ink">
                    <span className="mr-2 tabular-nums text-line-strong">{i + 1}</span>
                    {d.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <div className="divide-y divide-line">
            {DEMOS.map(({ id, title, body, C }) => (
              <section key={id} id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 py-10 first:pt-0">
                <h2 id={`${id}-h`} className="text-xl font-semibold tracking-[-0.01em]">{title}</h2>
                <p className="measure mt-2 text-silver">{body}</p>
                <div className="mt-6">
                  <C />
                </div>
              </section>
            ))}
            {programId && (
            <section id="solana" aria-labelledby="solana-h" className="scroll-mt-24 py-10">
              <h2 id="solana-h" className="text-xl font-semibold tracking-[-0.01em]">Verify on Solana</h2>
              <p className="measure mt-2 text-silver">An on-chain program checks the issuer signature and burns a nullifier in the same transaction as the protected action.</p>
              <div className="mt-6">
                <SolanaDemo programId={programId} cluster={process.env.NEXT_PUBLIC_TACTVEIL_SOLANA_CLUSTER ?? "devnet"} />
              </div>
            </section>
            )}
          </div>
        </div>
      </div>
      </div>
    </PlaygroundProvider>
  );
}
