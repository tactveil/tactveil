import type { Metadata } from "next";
import { Page } from "@/components/Site";

export const metadata: Metadata = { title: "Changelog", alternates: { canonical: "/changelog" } };

export default function Changelog() {
  return (
    <Page title="Changelog">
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
