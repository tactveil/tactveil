import type { Metadata } from "next";
import { Page, CodeBlock } from "@/components/Site";

export const metadata: Metadata = { title: "Architecture", alternates: { canonical: "/architecture" } };

export default function Architecture() {
  return (
    <Page title="Architecture" lead="One deployable service, one database, explicit trust boundaries. Simple to run, and easy to split later if scale demands it.">
      <CodeBlock code={`Browser (your site)                         Your backend
  @tactveil/sdk ──── publishable key ───┐       @tactveil/server ── secret key ──┐
  WebAuthn, Semaphore prover            │       offline TVA1 verification        │
                                        ▼                                        ▼
                         ┌────────────── Tactveil (Next.js, Node 24+) ─────────────┐
                         │ /api/v1/client/*   origin-checked browser endpoints      │
                         │ /api/v1/*          secret-key server endpoints           │
                         │ dashboard          passkey-authenticated, server actions │
                         │ crypto: OpenSSL (Ed25519, ML-DSA-65, SLH-DSA, AES-GCM)   │
                         │         Semaphore verifier (snarkjs), SimpleWebAuthn     │
                         └──────────────────────────┬─────────────────────────────┘
                                                    ▼
                                         PostgreSQL (or embedded for dev)
                                                    ┊ optional
                                         Solana: tactveil_authorization program`} />
      <h2>Decisions</h2>
      <ul>
        <li><strong>One service.</strong> The API, dashboard, docs and playground ship together. There are no microservices until something needs to scale on its own.</li>
        <li><strong>PostgreSQL only.</strong> Challenges, codes and nullifiers rely on single-statement atomic consumption (<code>DELETE … RETURNING</code>, unique inserts), so Redis is not required. The embedded PGlite engine gives zero-setup development with the same SQL.</li>
        <li><strong>Reviewed implementations.</strong> OpenSSL through Node.js for ML-DSA, SLH-DSA, Ed25519 and AES-GCM. SimpleWebAuthn for WebAuthn. Semaphore for zero-knowledge membership. @noble/post-quantum in browsers, cross-checked against OpenSSL in tests. No custom primitives.</li>
        <li><strong>Stateless verification.</strong> Integrators verify authorizations offline with published keys. Only single-use consumption calls back to Tactveil.</li>
      </ul>
      <p>The full decision log is in docs/decisions in the repository.</p>
    </Page>
  );
}
