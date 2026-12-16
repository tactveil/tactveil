import Link from "next/link";
import { highlight } from "sugar-high";
import { demoProject } from "@/lib/developer";
import { HeroDemo } from "@/components/HeroDemo";
import { CodeBlock } from "@/components/Site";
import { VeilBackdrop, SealRing } from "@/components/motion/Shaders";
import { Intro } from "@/components/home/Intro";
import { Story } from "@/components/home/Story";
import { Stats, type Stat } from "@/components/home/Stats";
import { Modules, type ModuleEntry } from "@/components/home/Modules";
import { Strike } from "@/components/home/Strike";
import { SmoothScroll } from "@/components/motion/SmoothScroll";

export const dynamic = "force-dynamic";

const STANDARDS = ["WebAuthn / FIDO2", "FIPS 204 ML-DSA", "FIPS 203 ML-KEM", "FIPS 205 SLH-DSA", "Semaphore v4", "Solana", "OpenSSL"];

const LIABILITIES = [
  ["Password hashes", "cracked offline after every breach"],
  ["SMS codes", "intercepted with a SIM swap"],
  ["Biometric templates", "leaked once, compromised for life"],
];

// Measured on Apple silicon, Node 26, OpenSSL 4.1 (docs/benchmarks/2026-12-15-baseline.json), the SDK build, and a Solana validator.
const STATS: Stat[] = [
  { value: 0, decimals: 0, unit: "bytes", label: "of biometric data we store" },
  { value: 4.5, decimals: 1, unit: "KB", label: "browser SDK, gzipped" },
  { value: 0.06, decimals: 2, unit: "ms", label: "ML-DSA-65 verification" },
  { value: 20639, decimals: 0, unit: "CU", label: "to verify and burn on Solana" },
];

const MODULES: Omit<ModuleEntry, "codeHtml">[] = [
  {
    name: "Auth",
    href: "/products/auth",
    line: "Passwordless sign-in with passkeys",
    detail: "Face, fingerprint or device PIN, verified on the user's device. Your backend receives a one-time code and swaps it for a session. No passwords to leak, no codes to phish.",
    crypto: "WebAuthn with ES256 or EdDSA, and ML-DSA-44/65 where the authenticator supports it.",
  },
  {
    name: "Verify",
    href: "/products/verify",
    line: "Approve one exact action",
    detail: "Bind a passkey approval to a specific withdrawal, transfer or settings change. The token names the action and payload, expires in minutes and works once.",
    crypto: "Passkey assertion over the action digest, sealed with Ed25519 and ML-DSA-65.",
  },
  {
    name: "Device",
    href: "/products/device",
    line: "Risk signals, with consent",
    detail: "Recognize returning browsers and ask for a step-up when something looks new. Identifiers are hashed per project, so nothing links a user across sites.",
    crypto: "Open-source FingerprintJS, stored as a project-keyed HMAC.",
  },
  {
    name: "Private",
    href: "/products/private",
    line: "Prove membership, reveal no one",
    detail: "Let any enrolled member vote, approve or claim without saying who they are. Each member acts once per scope, and revoked members cannot prove at all.",
    crypto: "Semaphore v4 zero-knowledge proofs (Groth16 on BN254) with scoped nullifiers.",
  },
  {
    name: "Quantum",
    href: "/products/quantum",
    line: "Signatures built for the quantum era",
    detail: "Every authorization carries an ML-DSA-65 signature next to Ed25519. The key manifest is signed with hash-based SLH-DSA, and your policy can require post-quantum passkeys.",
    crypto: "ML-DSA-65 (FIPS 204), ML-KEM-768 (FIPS 203), SLH-DSA-SHA2-128s (FIPS 205).",
  },
  {
    name: "Protocol",
    href: "/protocol",
    line: "Verify approvals on Solana",
    detail: "An Anchor program checks the Tactveil attestation and burns its nullifier in the same transaction as the protected action, so an approval cannot be replayed on-chain.",
    crypto: "Native Ed25519 program with instruction introspection and nullifier accounts, tested end to end on a Solana validator.",
  },
];

const MODULE_CODE: Record<string, string> = {
  Auth: `// browser
const { code } = await tactveil.signIn();

// your backend
const { subject, session } = await server.exchangeCode(code);`,
  Verify: `const { authorization } = await tactveil.authorize({
  action: "withdraw",
  payload: { amount: "250", asset: "USDC", to: destination },
});

await server.verifyAuthorization(authorization, { action: "withdraw", payload });`,
  Device: `// only after the user agrees
const tactveil = new Tactveil("pk_live_…", { deviceConsent: true });

// sign-in now carries a project-scoped risk signal
const { code } = await tactveil.signIn();`,
  Private: `await tactveil.enrollPrivate();

const proof = await tactveil.privateAuthorize({ scope: "proposal-42", action: "vote", payload });
await server.verifyPrivateProof(proof, { scope: "proposal-42" });`,
  Quantum: `const claims = await server.verifyAuthorization(token, { action, payload });
// Ed25519 and ML-DSA-65 both verified.
// A token missing either signature is a downgrade, and is rejected.`,
  Protocol: `import { buildVerifyInstructions } from "@tactveil/solana";

// fields and issuer signature come from POST /v1/solana/attest
const [ed25519Ix, verifyIx] = buildVerifyInstructions(attestation);
const tx = new Transaction().add(ed25519Ix, verifyIx, yourInstruction);`,
};

const BROWSER = `import { Tactveil } from "@tactveil/sdk";

const tactveil = new Tactveil("pk_live_…");

// 1. sign in with a passkey
const { code } = await tactveil.signIn();

// 3. approve one exact action
const { authorization } = await tactveil.authorize({ action: "withdraw", payload });`;

const SERVER = `import { TactveilServer } from "@tactveil/server";

const server = new TactveilServer({
  secretKey: process.env.TACTVEIL_SECRET_KEY,
});

// 2. swap the code for a session
const { subject, session } = await server.exchangeCode(code);

// 4. check both signatures, the payload and single use
await server.verifyAuthorization(authorization, { action: "withdraw", payload });`;

const SIGNATURES = [
  ["Ed25519", "Classical and battle-tested", "64-byte signature"],
  ["ML-DSA-65", "Post-quantum, NIST FIPS 204", "3,309-byte signature"],
  ["SLH-DSA-SHA2-128s", "Hash-based; seals the key manifest", "7,856-byte signature"],
];

export default async function Home() {
  const { publishableKey } = await demoProject();
  const modules: ModuleEntry[] = MODULES.map((m) => ({ ...m, codeHtml: highlight(MODULE_CODE[m.name]) }));
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Tactveil",
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Web",
    description: "Passkey authentication, action-bound authorization, zero-knowledge private authorization and post-quantum signatures for applications.",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };
  return (
    <>
      <SmoothScroll />
      {/* JSON-LD is a data block, not executed script, so the nonce CSP does not apply. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <section className="relative isolate flex min-h-[100svh] items-center overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <VeilBackdrop className="absolute inset-0" />
          <div className="absolute inset-0 bg-gradient-to-b from-obsidian/30 via-transparent to-obsidian" />
        </div>
        <Intro className="mx-auto grid w-full max-w-6xl items-center gap-14 px-5 pb-20 pt-32 sm:px-8 lg:grid-cols-[1.25fr_1fr]">
          <div>
            <h1 data-split data-intro className="display text-[clamp(2.9rem,6.6vw,5.9rem)]">
              Biometric security that never sees a biometric.
            </h1>
            <p data-intro className="lede mt-7 max-w-[36rem]">
              Passkey sign-in, per-action approvals, anonymous membership proofs and post-quantum signatures. Your users touch. You get cryptographic proof. Nobody gets their data.
            </p>
            <div data-intro className="mt-10 flex flex-wrap gap-3">
              <Link href="/signup" className="btn btn-primary">
                Start building for free
              </Link>
              <Link href="/playground" className="btn btn-quiet">
                Open the playground
              </Link>
            </div>
          </div>
          <div data-intro>
            <HeroDemo publishableKey={publishableKey} />
          </div>
        </Intro>
      </section>

      <section aria-label="Built on open standards" className="border-y border-line/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-10 gap-y-3 px-5 py-7 text-sm text-slate sm:px-8">
          <span className="text-silver">Built on open standards</span>
          {STANDARDS.map((s) => (
            <span key={s} className="whitespace-nowrap">
              {s}
            </span>
          ))}
        </div>
      </section>

      <section aria-labelledby="problem-h" className="mx-auto max-w-6xl px-5 pt-32 sm:px-8 sm:pt-40">
        <div className="grid gap-14 lg:grid-cols-2">
          <h2 id="problem-h" className="headline text-[clamp(2.2rem,4.6vw,3.8rem)]">
            Most sign-in stacks store exactly what attackers want.
          </h2>
          <div>
            <Strike>
              <ul className="divide-y divide-line border-y border-line">
                {LIABILITIES.map(([what, why]) => (
                  <li key={what} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-5">
                    <span className="relative text-[clamp(1.3rem,2.4vw,1.8rem)] font-semibold tracking-[-0.02em] text-silver">
                      {what}
                      <span data-strike aria-hidden className="absolute left-[-2%] right-[-2%] top-[55%] h-[2px] origin-left bg-lavender" />
                    </span>
                    <span className="text-slate">{why}</span>
                  </li>
                ))}
              </ul>
            </Strike>
            <p className="lede mt-8">
              Tactveil keeps none of them. It holds public keys and signatures, which are worthless to anyone who steals them. The secret stays in your user&apos;s hand.
            </p>
          </div>
        </div>
      </section>

      <div className="pt-16 sm:pt-24">
        <Story />
      </div>

      <section aria-labelledby="numbers-h" className="mx-auto max-w-6xl px-5 pt-16 sm:px-8">
        <h2 id="numbers-h" className="headline max-w-2xl text-[clamp(2rem,4vw,3.2rem)]">
          Fast enough to put on every click that matters.
        </h2>
        <p className="lede measure mt-5">Post-quantum signatures sound expensive. Verifying one takes less time than drawing a single frame of your interface.</p>
        <div className="mt-12">
          <Stats stats={STATS} note="Verification: median of 300 runs on Apple silicon with Node 26 and OpenSSL 4.1. SDK: core bundle, gzipped. On-chain cost: measured on a Solana validator." />
        </div>
        <Link href="/verify" className="mt-8 inline-flex text-sm font-medium text-lavender underline decoration-lavender/40 underline-offset-4 hover:decoration-lavender">
          Verify our signing keys from your browser
        </Link>
      </section>

      <section aria-labelledby="modules-h" className="mx-auto max-w-6xl px-5 pt-32 sm:px-8 sm:pt-40">
        <h2 id="modules-h" className="headline max-w-3xl text-[clamp(2.2rem,4.6vw,3.8rem)]">
          Six modules. One SDK. Use one or all of them.
        </h2>
        <div className="mt-14">
          <Modules modules={modules} />
        </div>
      </section>

      <section aria-labelledby="integrate-h" className="mx-auto max-w-6xl px-5 pt-32 sm:px-8 sm:pt-40">
        <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <h2 id="integrate-h" className="headline text-[clamp(2.2rem,4.6vw,3.8rem)]">Four calls. Live this afternoon.</h2>
            <p className="lede mt-6">Two in the browser, two on your server. Challenges, origin checks, key rotation and replay protection run inside Tactveil, so there is nothing else to wire up.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/docs" className="btn btn-primary">
                Read the quickstart
              </Link>
              <Link href="/developers" className="btn btn-quiet">
                See the SDKs
              </Link>
            </div>
          </div>
          <div className="min-w-0 space-y-4">
            <CodeBlock label="app.ts, in the browser" code={BROWSER} />
            <CodeBlock label="server.ts, on your backend" code={SERVER} />
          </div>
        </div>
      </section>

      <section aria-labelledby="pq-h" className="mx-auto max-w-6xl px-5 pt-32 sm:px-8 sm:pt-40">
        <div className="panel grain relative overflow-hidden p-8 sm:p-12">
          <div className="grid gap-12 lg:grid-cols-2">
            <div>
              <h2 id="pq-h" className="headline text-[clamp(2rem,3.6vw,2.9rem)]">A second signature, built for the quantum era.</h2>
              <p className="lede mt-6">
                Every authorization token Tactveil issues is signed twice: with Ed25519 and with NIST&apos;s post-quantum ML-DSA-65. Your server rejects the token unless both signatures hold, so forging one would take breaking both schemes.
              </p>
              <p className="mt-5 text-silver">
                Our signing keys are published in a manifest sealed with SLH-DSA, a hash-based scheme. Most passkeys today still sign with classical P-256, and zero-knowledge proofs use classical curves; Tactveil labels each one, prefers ML-DSA passkeys when the device offers them, and lets your policy require them.
              </p>
              <Link href="/products/quantum" className="mt-8 inline-flex text-sm font-medium text-lavender underline decoration-lavender/40 underline-offset-4 hover:decoration-lavender">
                See every algorithm we use
              </Link>
            </div>
            <ul aria-label="Signatures behind every authorization" className="flex flex-col justify-center gap-4">
              {SIGNATURES.map(([alg, what, size]) => (
                <li key={alg} className="rounded-xl border border-line bg-obsidian/70 p-5">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="font-mono text-ink">{alg}</span>
                    <span className="text-xs text-slate">{size}</span>
                  </div>
                  <p className="mt-1 text-sm text-silver">{what}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="cta-h" className="relative isolate mt-20 overflow-hidden sm:mt-28">
        <div className="absolute inset-0 -z-10 [mask-image:linear-gradient(transparent,black_22%,black_78%,transparent)]">
          <SealRing className="absolute inset-0" />
          <div className="absolute inset-0 bg-[radial-gradient(closest-side,rgb(8_10_15/0.55),transparent)]" />
        </div>
        <div className="mx-auto flex min-h-[80svh] max-w-3xl flex-col items-center justify-center px-5 py-24 text-center">
          <h2 id="cta-h" className="display text-[clamp(2.6rem,6vw,5rem)]">Your users are one touch away.</h2>
          <p className="lede mt-6 max-w-xl">Free to start, with every module and all the cryptography included. No card, no password, not even an email: you sign up with a passkey.</p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className="btn btn-primary">
              Create your account
            </Link>
            <Link href="/docs" className="btn btn-quiet">
              Read the docs
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
