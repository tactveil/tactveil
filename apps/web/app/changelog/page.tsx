import type { Metadata } from "next";
import { Page } from "@/components/Site";

export const metadata: Metadata = { title: "Changelog", alternates: { canonical: "/changelog" } };

export default function Changelog() {
  return (
    <Page title="Changelog">
      <h2>0.1.5, 2 January 2027</h2>
      <ul>
        <li>Browser SDK: importPrivateCredential rejects a malformed backup with invalid_private_credential instead of storing it as a different identity.</li>
        <li>Browser SDK: private credential calls report blocked browser storage as storage_unavailable.</li>
      </ul>
      <h2>0.1.4, 31 December 2026</h2>
      <ul>
        <li>Server SDK: verifyToken accepts a clock skew of 0 to 300 seconds only, and rejects tokens whose expiry is not after their issue time.</li>
        <li>NULL403 demo runs on null403 0.25.0.</li>
      </ul>
      <h2>0.1.3, 26 December 2026</h2>
      <ul>
        <li>NULL403 demo in the playground: an AI agent asks through NULL403 for one action its grant does not cover. Your passkey approves that exact signed request, and the backend then signs a one-time NULL403 grant. Replays and swapped requests are refused.</li>
        <li>Tactveil × NULL403 page at /null403 with its own link preview.</li>
        <li>Server SDK: canonical JSON rejects non-plain objects, and the secret key is only sent over HTTPS (or HTTP to localhost).</li>
      </ul>
      <h2>0.1.2, 26 December 2026</h2>
      <ul>
        <li>New brand mark: a constructed fingerprint seal, used across the site, icons and package READMEs.</li>
        <li>JellyJelly tip demo at /jellyjelly and in the playground: your passkey approves one exact tip on a live JellyJelly post, checked against the real post and accepted once. No funds move.</li>
        <li>Every main page now has its own link preview image.</li>
        <li>Signed NULL403 builder listing served at /.well-known/null403-builder.json.</li>
        <li>The Tactveil token contract address is shown in the header and footer, with one-click copy.</li>
      </ul>
      <h2>0.1.1, 16 December 2026</h2>
      <ul>
        <li>New site design: scroll-driven walkthrough of a passkey approval, module explorer, measured performance figures.</li>
        <li>Dashboard routes now redirect to sign-in and return you to the page you asked for.</li>
        <li>The public demo project follows the deployment&apos;s configured origin.</li>
        <li>The status page no longer shows internal error details.</li>
      </ul>
      <h2>0.1.0, 15 December 2026</h2>
      <p>First release.</p>
      <ul>
        <li>Passkey registration, discoverable sign-in, enrollment tokens for added devices and recovery, sessions.</li>
        <li>Action authorization with TVA1 tokens signed by Ed25519 and ML-DSA-65, offline verification, single-use consumption.</li>
        <li>Private authorization with Semaphore v4: passkey-approved enrollment, root versioning, revocation roots, scoped nullifiers.</li>
        <li>SLH-DSA-signed key manifest; ML-DSA passkey preference and requirement policy.</li>
        <li>Consent-gated device risk with project-scoped HMAC storage and retention.</li>
        <li>Dashboard, playground, browser and server SDKs, example application.</li>
        <li>Solana verifier program (Anchor 1.2.2), verified end to end with Tactveil-issued attestations: about 20,600 compute units per check, replays rejected.</li>
      </ul>
    </Page>
  );
}
