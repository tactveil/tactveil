import type { Metadata } from "next";
import { Page, CodeBlock } from "@/components/Site";

export const metadata: Metadata = { title: "SDKs", description: "Tactveil SDKs for browsers, React, Node.js servers and Solana.", alternates: { canonical: "/developers" } };

export default function Developers() {
  return (
    <Page title="SDKs" lead="Two packages cover most applications: one for the browser, one for your server. Heavy cryptography loads only when you use it.">
      <table>
        <thead><tr><th>Package</th><th>Runs in</th><th>Use it for</th></tr></thead>
        <tbody>
          <tr><td><code>@tactveil/sdk</code></td><td>Browser</td><td>signUp, signIn, addPasskey, authorize, enrollPrivate, privateAuthorize. 4.5 KB gzipped core; the ZK prover (140 KB gzipped) and FingerprintJS (16 KB) are separate lazy chunks.</td></tr>
          <tr><td><code>@tactveil/sdk/react</code></td><td>React 18+</td><td>The TactveilButton component.</td></tr>
          <tr><td><code>@tactveil/server</code></td><td>Node.js 24.7+</td><td>exchangeCode, verifySession, verifyAuthorization (offline hybrid verification), verifyPrivateProof, createEnrollmentToken, revokePrivate.</td></tr>
          <tr><td><code>@tactveil/solana</code></td><td>Node.js, browser</td><td>Builds the Ed25519 and verify_and_consume instructions for the on-chain verifier.</td></tr>
        </tbody>
      </table>
      <p>The package names are reserved in this repository and have not been published to npm. Until they are, use the workspace packages or the bundled build in <code>packages/sdk/dist</code>.</p>
      <h2>Errors</h2>
      <p>Every SDK error carries a stable <code>code</code>. In the browser: <code>cancelled</code>, <code>rp_mismatch</code>, <code>credential_exists</code>, <code>network_error</code>, <code>not_enrolled</code>, plus any API error code. On the server, <code>TactveilApiError</code> includes the HTTP status and request ID, and <code>TokenError</code> uses codes such as <code>downgrade</code>, <code>bad_signature</code>, <code>expired</code> and <code>wrong_digest</code>.</p>
      <h2>Browser support</h2>
      <CodeBlock code={`const caps = await Tactveil.capabilities();
// { webauthn: true, platformAuthenticator: true, conditionalMediation: true }`} />
    </Page>
  );
}
