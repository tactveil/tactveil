import type { Metadata } from "next";
import Link from "next/link";
import { CodeBlock, PageGlow } from "@/components/Site";
import { ManifestCheck } from "@/components/verify/ManifestCheck";

export const metadata: Metadata = {
  title: "Verify it yourself",
  description: "Check Tactveil's claims against live endpoints, in your browser and with OpenSSL. No account needed.",
  alternates: { canonical: "/verify" },
};

const ORIGIN = process.env.TACTVEIL_ORIGIN ?? "http://localhost:3000";

const OPENSSL = `# Fetch the live manifest and check its SLH-DSA signature with OpenSSL 3.5+ (Node 24+).
curl -s ${ORIGIN}/api/v1/keys > keys.json
node --input-type=module -e '
import { readFileSync } from "node:fs";
import { createPublicKey, verify } from "node:crypto";
const { data } = JSON.parse(readFileSync("keys.json", "utf8"));
const canon = (v) => Array.isArray(v) ? "[" + v.map(canon).join(",") + "]"
  : v && typeof v === "object" ? "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}"
  : JSON.stringify(v);
const message = Buffer.from("tactveil/key-manifest/v1\\n" + canon(data.keys));
const key = createPublicKey({ key: Buffer.from(data.anchor.spki, "base64url"), format: "der", type: "spki" });
console.log(verify(null, message, key, Buffer.from(data.manifestSignature, "base64url")) ? "manifest OK" : "manifest INVALID");
'`;

interface Evidence {
  claim: string;
  check: React.ReactNode;
}

export default function Verify() {
  const repo = process.env.TACTVEIL_REPO_URL || "https://github.com/tactveil/tactveil";
  const programId = process.env.NEXT_PUBLIC_TACTVEIL_SOLANA_PROGRAM_ID;
  const cluster = process.env.NEXT_PUBLIC_TACTVEIL_SOLANA_CLUSTER ?? "devnet";
  const evidence: Evidence[] = [
    { claim: "Signing keys are public and sealed with hash-based SLH-DSA", check: <>The check above, or <Link href="/api/v1/keys" prefetch={false}>/api/v1/keys</Link> with the OpenSSL script below.</> },
    { claim: "Every authorization carries Ed25519 and ML-DSA-65 signatures", check: <><Link href="/playground#verify">Playground: approve one exact action</Link>. Your browser re-verifies both signatures with @noble against the published keys, and a changed payload is refused.</> },
    { claim: "Post-quantum signatures and key exchange run in the browser", check: <><Link href="/playground#ml-dsa">ML-DSA-65</Link> and <Link href="/playground#ml-kem">ML-KEM-768</Link> demos. No account or passkey needed.</> },
    { claim: "Zero-knowledge membership proofs are real Groth16 proofs", check: <><Link href="/playground#private">Playground: prove membership</Link> generates a Semaphore v4 proof in your browser; the server verifies it and rejects a reused nullifier.</> },
    { claim: "Passkey sign-in with no passwords", check: <><Link href="/signup">Create an account</Link>: the dashboard itself signs in only with passkeys.</> },
    { claim: "The SDKs are published on npm", check: <><a href="https://www.npmjs.com/package/@tactveil/sdk">@tactveil/sdk</a>, <a href="https://www.npmjs.com/package/@tactveil/server">@tactveil/server</a> and <a href="https://www.npmjs.com/package/@tactveil/solana">@tactveil/solana</a>.</> },
    { claim: "API readiness", check: <><Link href="/api" prefetch={false}>API index</Link>. SDK origin <code>https://tactveil.com</code>. <Link href="/api/v1/health" prefetch={false}>GET /api/v1/health</Link> checks database connectivity and the active issuer key pair. <Link href="/protocol">Solana mainnet issuer initialization</Link> is pending. The program checks Ed25519 only. Your server checks ML-DSA-65 off-chain.</> },
    { claim: "The API is documented", check: <><Link href="/api/openapi" prefetch={false}>OpenAPI 3.1 document</Link>, generated from the same table that routes requests.</> },
    { claim: "The service is up", check: <><Link href="/status">Status</Link> runs live database and key checks on every load.</> },
    ...(programId
      ? [{ claim: `Verifier program on Solana ${cluster}`, check: <a href={`https://explorer.solana.com/address/${programId}?cluster=${cluster}`}>Program {programId.slice(0, 8)}… on Solana Explorer</a> }]
      : []),
    ...(repo ? [{ claim: "The code is open", check: <a href={repo}>Source repository</a> }] : []),
  ];

  return (
    <div className="relative">
      <PageGlow />
      <div className="relative mx-auto max-w-6xl px-5 pt-36 sm:px-8 sm:pt-44">
        <h1 className="headline max-w-3xl text-[clamp(2.5rem,6vw,4.2rem)]">Don&apos;t trust us. Verify it.</h1>
        <p className="lede measure mt-6">Every claim on this site points to something you can run. Start here: fetch our live signing keys and check their post-quantum signature with code that is not ours.</p>

        <div className="mt-12 max-w-3xl">
          <ManifestCheck />
        </div>

        <section aria-labelledby="evidence-h" className="mt-24">
          <h2 id="evidence-h" className="headline text-[clamp(1.8rem,3vw,2.4rem)]">Claim by claim</h2>
          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line-strong text-slate">
                  <th scope="col" className="w-[40%] py-3 pr-6 font-medium">What we say</th>
                  <th scope="col" className="py-3 font-medium">How to check it</th>
                </tr>
              </thead>
              <tbody className="[&_a]:text-lavender [&_a]:underline [&_a]:decoration-lavender/40 [&_a]:underline-offset-4">
                {evidence.map((e) => (
                  <tr key={e.claim} className="border-b border-line align-top">
                    <th scope="row" className="py-5 pr-6 font-medium text-ink">{e.claim}</th>
                    <td className="py-5 text-silver">{e.check}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="openssl-h" className="mt-24 max-w-3xl">
          <h2 id="openssl-h" className="headline text-[clamp(1.8rem,3vw,2.4rem)]">Check it with OpenSSL</h2>
          <p className="mt-4 text-silver">The same manifest check, run on your machine with a different implementation.</p>
          <div className="mt-6">
            <CodeBlock label="terminal" code={OPENSSL} />
          </div>
        </section>
      </div>
    </div>
  );
}
