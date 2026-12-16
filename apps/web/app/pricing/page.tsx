import type { Metadata } from "next";
import Link from "next/link";
import { PageGlow } from "@/components/Site";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Start free with every module. Self-host or talk to us when you need dedicated capacity.",
  alternates: { canonical: "/pricing" },
};

const DEVELOPER = [
  "All six modules: Auth, Verify, Device, Private, Quantum, Protocol",
  "Hybrid Ed25519 and ML-DSA-65 authorization tokens",
  "Test and live projects, publishable and secret keys",
  "Dashboard with users, credentials, usage and event log",
  "Browser, React and server SDKs",
];

const SCALE = [
  "Self-host with the Docker image and your own PostgreSQL",
  "Your own master key, issuer keys and key rotation",
  "Custom rate limits and dedicated capacity",
  "Direct engineering support during integration",
];

const FAQ: [string, string][] = [
  ["Is the free plan limited in security?", "No. Every plan gets the same cryptography and the same checks. Paid capacity buys scale and support, never stronger security."],
  ["Do you store biometric data?", "Never. Face and fingerprint checks happen on your users' devices. Tactveil receives public keys and signatures."],
  ["Can I leave?", "Yes. Export a user's data from the dashboard at any time, and every SDK call maps to a documented REST endpoint in the OpenAPI spec. Self-hosting runs the same code."],
  ["How is usage counted?", "Per project: sign-ins, authorizations, private verifications and device checks, all visible in the dashboard."],
];

export default function Pricing() {
  const sales = process.env.TACTVEIL_SALES_EMAIL;
  return (
    <div className="relative">
      <PageGlow />
      <div className="relative mx-auto max-w-6xl px-5 pt-36 sm:px-8 sm:pt-44">
        <h1 className="headline max-w-3xl text-[clamp(2.5rem,6vw,4.2rem)]">Start free. Every module included.</h1>
        <p className="lede measure mt-6">No card, no trial clock. Build and launch on the full platform, then talk to us when you need dedicated capacity.</p>

        <div className="mt-16 grid gap-5 lg:grid-cols-2">
          <section aria-labelledby="dev-h" className="panel flex flex-col p-8 sm:p-10">
            <h2 id="dev-h" className="text-lg font-semibold">Developer</h2>
            <p className="mt-6 flex items-baseline gap-2">
              <span className="text-6xl font-semibold tracking-[-0.04em]">$0</span>
              <span className="text-slate">to start</span>
            </p>
            <p className="mt-4 text-silver">Everything you need to ship passkeys, approvals and post-quantum tokens.</p>
            <ul className="mt-8 space-y-3 text-sm text-silver">
              {DEVELOPER.map((f) => (
                <li key={f} className="flex gap-3">
                  <span aria-hidden className="mt-[0.55rem] h-1 w-3 shrink-0 rounded-full bg-lavender" />
                  {f}
                </li>
              ))}
            </ul>
            <Link href="/signup" className="btn btn-primary mt-10 self-start">
              Create your account
            </Link>
          </section>

          <section aria-labelledby="scale-h" className="flex flex-col rounded-[14px] border border-line p-8 sm:p-10">
            <h2 id="scale-h" className="text-lg font-semibold">Scale</h2>
            <p className="mt-6 flex items-baseline gap-2">
              <span className="text-6xl font-semibold tracking-[-0.04em]">Custom</span>
            </p>
            <p className="mt-4 text-silver">For teams running Tactveil on their own infrastructure or at high volume.</p>
            <ul className="mt-8 space-y-3 text-sm text-silver">
              {SCALE.map((f) => (
                <li key={f} className="flex gap-3">
                  <span aria-hidden className="mt-[0.55rem] h-1 w-3 shrink-0 rounded-full bg-line-strong" />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-10 flex flex-wrap gap-3">
              {sales && (
                <a href={`mailto:${sales}`} className="btn btn-primary">
                  Talk to us
                </a>
              )}
              <Link href="/docs#self-hosting" className="btn btn-quiet">
                Read the self-hosting guide
              </Link>
            </div>
          </section>
        </div>

        <section aria-labelledby="faq-h" className="mt-28 grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <h2 id="faq-h" className="headline text-[clamp(1.8rem,3vw,2.4rem)]">Questions</h2>
          <dl className="divide-y divide-line border-y border-line">
            {FAQ.map(([q, a]) => (
              <div key={q} className="py-6">
                <dt className="font-medium text-ink">{q}</dt>
                <dd className="mt-2 text-silver">{a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
