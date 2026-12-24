import type { Metadata } from "next";
import Link from "next/link";
import { CodeBlock, PageGlow } from "@/components/Site";
import { endpoints } from "@/lib/api";
import { SUMMARIES } from "@/lib/api-docs";

export const metadata: Metadata = {
  title: "Documentation",
  description: "Quickstart, concepts, SDK and REST API reference for Tactveil.",
  alternates: { canonical: "/docs" },
};

const TOC: [string, string][] = [
  ["quickstart", "Five-minute quickstart"],
  ["concepts", "Concepts"],
  ["browser", "Browser SDK"],
  ["react", "React and Next.js"],
  ["backend", "Backend integration"],
  ["domains", "Domains and relying parties"],
  ["credentials", "Credentials and recovery"],
  ["verify", "Action authorization"],
  ["private", "Private authorization"],
  ["quantum", "Post-quantum security"],
  ["solana", "Solana"],
  ["api", "REST API reference"],
  ["errors", "Error reference"],
  ["self-hosting", "Local development and self-hosting"],
  ["troubleshooting", "Troubleshooting"],
  ["roadmap", "On the roadmap"],
];

const ERRORS: [string, number, string][] = [
  ["invalid_request", 400, "A field is missing or malformed. The message names the field."],
  ["challenge_invalid", 400, "The challenge was already used or never existed. Start the ceremony again."],
  ["challenge_expired", 400, "More than five minutes passed. Start again."],
  ["registration_rejected / assertion_rejected", 400, "WebAuthn verification failed: origin, RP ID, user verification or signature."],
  ["credential_unknown", 400, "The passkey is not registered in this project or was revoked."],
  ["pq_required", 400, "The project requires an ML-DSA passkey and the authenticator created a classical one."],
  ["unauthorized", 401, "Missing, invalid, revoked or wrong-environment key; or an expired code or session."],
  ["authorization_invalid", 401, "Signature, digest, action, audience or expiry check failed, or a mandated signature is missing."],
  ["origin_not_allowed", 403, "The request's Origin is not in the project's authorized origins."],
  ["private_disabled", 403, "Turn on private authorization for the project."],
  ["authorization_used", 409, "The authorization was already consumed (replay)."],
  ["nullifier_used", 409, "This member already acted within this scope."],
  ["stale_root", 400, "The proof used a superseded or pre-revocation group root. Fetch the group and prove again."],
  ["invalid_proof", 400, "The zero-knowledge proof did not verify."],
  ["rate_limited", 429, "Too many requests from this client. Retry after a minute."],
];

export default function Docs() {
  const api = Object.entries(endpoints).map(([k, ep]) => ({ key: k, auth: ep.auth, ...SUMMARIES[k] }));
  return (
    <div className="relative">
      <PageGlow />
    <div className="relative mx-auto grid max-w-6xl gap-12 px-5 pt-36 sm:px-8 sm:pt-44 lg:grid-cols-[13rem_1fr]">
      <nav aria-label="Documentation" className="hidden lg:block">
        <ul className="sticky top-24 space-y-2 border-l border-line pl-4 text-sm text-slate">
          {TOC.map(([id, label]) => (
            <li key={id}><a href={`#${id}`} className="hover:text-ink">{label}</a></li>
          ))}
        </ul>
      </nav>
      <article className="prose-tv min-w-0 max-w-[72ch]">
        <h1 className="text-[clamp(2.2rem,5vw,3.05rem)] font-semibold leading-[1.08] tracking-[-0.025em] text-ink">Documentation</h1>
        <p className="text-lg">Everything below runs against a local Tactveil started with <code>pnpm dev</code>. Replace <code>http://localhost:3000</code> with your deployment&apos;s URL in production.</p>

        <h2 id="quickstart">Five-minute quickstart</h2>
        <ol>
          <li>Start Tactveil: <code>pnpm install &amp;&amp; pnpm dev</code>. No database setup is needed for development.</li>
          <li>Open <Link href="/signup">/signup</Link> and create an account with a passkey.</li>
          <li>Create a project with authorized origin <code>http://localhost:4000</code>. Copy both keys; the secret key is shown once.</li>
          <li>Put the keys in <code>examples/vanilla-js/.env</code> (copy <code>.env.example</code>) and run <code>pnpm example</code>.</li>
          <li>Open <code>http://localhost:4000</code>: create an account, approve a withdrawal, replay it, enroll a private credential and vote.</li>
        </ol>

        <h2 id="concepts">Concepts</h2>
        <ul>
          <li><strong>Project:</strong> one application environment (test or live) with its own keys, authorized origins, relying-party ID, users and policies.</li>
          <li><strong>Publishable key</strong> (<code>pk_…</code>): identifies the project in browsers. It is accepted only from authorized origins.</li>
          <li><strong>Secret key</strong> (<code>sk_…</code>): authenticates your backend. Never put it in a browser; Tactveil rejects secret-key calls that carry an Origin header.</li>
          <li><strong>Subject</strong> (<code>usr_…</code>): a random user ID scoped to one project. The same person in two projects gets unrelated subjects.</li>
          <li><strong>One-time code:</strong> what the browser receives after a passkey ceremony. Your backend exchanges it within two minutes, once.</li>
          <li><strong>Authorization (TVA1):</strong> a signed, single-use approval of one action and payload.</li>
        </ul>

        <h2 id="browser">Browser SDK</h2>
        <CodeBlock code={`import { Tactveil } from "@tactveil/sdk";
const auth = new Tactveil("pk_test_…", { apiUrl: "http://localhost:3000" });

await auth.signUp({ userName: "ada@example.com" }); // → { code, expiresAt }
await auth.signIn();                                 // discoverable: no username field
await auth.addPasskey(enrollmentToken);              // second device or recovery
await auth.authorize({ action: "withdraw", payload }); // → { authorization, digest, expiresAt }`} />
        <p>Device risk: pass <code>deviceConsent: true</code> to the constructor only after the user agrees, and turn it on for the project. Otherwise FingerprintJS is never loaded.</p>

        <h2 id="react">React and Next.js</h2>
        <CodeBlock code={`import { TactveilButton } from "@tactveil/sdk/react";

<TactveilButton projectKey="pk_test_…" options={{ apiUrl }} onSuccess={({ code }) => exchange(code)} />`} />
        <p>In Next.js, exchange the code in a route handler and set an HttpOnly cookie. The dashboard&apos;s Integrate tab generates this handler with your keys filled in.</p>

        <h2 id="backend">Backend integration</h2>
        <CodeBlock code={`import { TactveilServer } from "@tactveil/server";
const tv = new TactveilServer({ secretKey: process.env.TACTVEIL_SECRET_KEY, baseUrl: "http://localhost:3000" });

const { subject, session, credential, device } = await tv.exchangeCode(code);
const s = await tv.verifySession(session.token);   // null when expired or revoked
await tv.revokeSession(session.token);`} />
        <p>Requires Node.js 24.7 or later, for ML-DSA in <code>node:crypto</code>.</p>

        <h2 id="domains">Domains and relying parties</h2>
        <p>A passkey belongs to one relying-party ID (a domain). It works on that domain and its subdomains, never on unrelated domains. Set the RP ID to your registrable domain (for example <code>example.com</code>) to share passkeys across <code>app.example.com</code> and <code>login.example.com</code>. Tactveil rejects origins that are not under the RP ID. Use https origins in production; http is allowed only for <code>localhost</code> and its subdomains.</p>

        <h2 id="credentials">Credentials and recovery</h2>
        <p>Users can hold several passkeys. To add one on a new device, or to recover an account, your backend runs your own identity checks (an email link, support review) and then calls <code>tv.createEnrollmentToken(subject)</code>. The token is valid for 15 minutes, works once, and is as powerful as a sign-in, so issue it only after real verification. Revoke passkeys from the dashboard; revocation also ends that user&apos;s sessions.</p>

        <h2 id="verify">Action authorization</h2>
        <CodeBlock code={`// browser
const { authorization } = await auth.authorize({
  action: "withdraw",
  payload: { amountMinor: "250000000", asset: "USDC", destination },
});
// server: recompute from what you will execute, verify both signatures, burn it
// subject is checked before the approval is consumed
await tv.verifyAuthorization(authorization, { action: "withdraw", payload, subject: currentUser.subject });`} />
        <ul>
          <li>Action names match <code>{"/^[a-z][a-z0-9_.:-]{0,63}$/"}</code>. Payloads are JSON; numbers must be integers, so send amounts as strings.</li>
          <li>The digest is <code>{'SHA-256("tactveil/action-digest/v1\\n" ‖ canonicalJson({v:1, project, action, payload}))'}</code> with sorted keys.</li>
          <li>Lifetime is 120 seconds by default (30 to 900 configurable). Each authorization can be consumed once.</li>
        </ul>

        <h2 id="private">Private authorization</h2>
        <CodeBlock code={`await auth.enrollPrivate();  // passkey approves enrolling this browser's commitment
const p = await auth.privateAuthorize({ action: "vote", payload: { proposal: "42" }, scope: "proposal-42" });
await tv.verifyPrivateProof(p, { scope: "proposal-42" });  // scope comes from YOUR backend`} />
        <ul>
          <li>Without <code>scope</code>, each challenge is its own scope (single use). With a scope, each member can act once in it. Your backend states the scope it expects in <code>verifyPrivateProof</code>; a proof made for any other scope is rejected, so a browser cannot vote twice by choosing a fresh scope.</li>
          <li>Back up a member secret with <code>exportPrivateCredential()</code>, or enroll each device separately; both count as members.</li>
          <li>Groups of one or two members are not anonymous in practice. The SDK reports the group size.</li>
          <li>A proof shows membership, not a fresh biometric check. Combine it with <code>authorize()</code> when you need both. Doing so reveals the user to Tactveil, but not to observers of the proof.</li>
        </ul>

        <h2 id="quantum">Post-quantum security</h2>
        <p>Authorizations are signed with Ed25519 and ML-DSA-65, and <code>@tactveil/server</code> requires both by default. To change that, pass <code>requiredAlgs</code>; a token that omits a required algorithm fails with <code>downgrade</code>. Verify the key manifest against the SLH-DSA anchor from <code>/api/v1/keys</code> if you want to pin trust. Project policy can prefer or require ML-DSA passkeys; the credential algorithm is in every session and authorization. The algorithm inventory is in CRYPTOGRAPHY.md.</p>

        <h2 id="solana">Solana</h2>
        <p>See <Link href="/protocol">Protocol</Link>. The mainnet program is deployed. The issuer is initialized. A mainnet approval finalized and a replay was rejected in simulation.</p>

        <h2 id="api">REST API reference</h2>
        <p><Link href="/api" prefetch={false}>API index</Link> · <Link href="/api/health" prefetch={false}>Health</Link></p>
        <p>Use <code>https://tactveil.com/api/v1</code> for REST requests. The browser and server SDKs append the path automatically. Keep the default SDK origin <code>https://tactveil.com</code>.</p>
        <p>Health returns <code>status</code> with HTTP 200 or 503. Other v1 responses are <code>{"{ data, requestId }"}</code> or <code>{"{ error: { code, message }, requestId }"}</code>. Machine-readable: <a href="/api/openapi">OpenAPI 3.1</a>.</p>
        <table>
          <thead><tr><th>Endpoint</th><th>Auth</th><th>Description</th></tr></thead>
          <tbody>
            {api.map((e) => (
              <tr key={e.key}>
                <td><code>{e.key.replace(" ", " /api/v1/")}</code></td>
                <td>{e.auth}</td>
                <td>{e.summary}{e.body && <><br /><span className="text-slate">Body: {e.body}</span></>}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2 id="errors">Error reference</h2>
        <table>
          <thead><tr><th>Code</th><th>Status</th><th>Meaning and fix</th></tr></thead>
          <tbody>{ERRORS.map(([c, s, m]) => <tr key={c}><td><code>{c}</code></td><td>{s}</td><td>{m}</td></tr>)}</tbody>
        </table>

        <h2 id="self-hosting">Local development and self-hosting</h2>
        <CodeBlock code={`pnpm install
pnpm dev                       # http://localhost:3000, embedded Postgres in apps/web/.data
pnpm test                      # unit + API integration tests
node tests/e2e/acceptance.mjs  # browser end-to-end (needs pnpm dev running)

# production
docker compose -f infrastructure/docker/compose.yml up --build`} />
        <p>Production requires <code>DATABASE_URL</code>, <code>TACTVEIL_MASTER_KEY</code> (32 random bytes, base64), <code>TACTVEIL_ORIGIN</code> and <code>TACTVEIL_RP_ID</code>. See <code>.env.example</code>.</p>

        <h2 id="troubleshooting">Troubleshooting</h2>
        <ul>
          <li><strong>origin_not_allowed:</strong> add the exact origin (scheme, host, port) under Domains.</li>
          <li><strong>rp_mismatch / SecurityError:</strong> the page&apos;s host is not the RP ID or a subdomain of it.</li>
          <li><strong>The passkey prompt offers the wrong account:</strong> several projects share one RP ID (common on localhost). Use separate hosts such as <code>app.localhost</code>.</li>
          <li><strong>stale_root:</strong> someone enrolled or was revoked between fetching the group and verifying. Prove again.</li>
        </ul>

        <h2 id="roadmap">On the roadmap</h2>
        <p>Next up: hosted sign-in pages with OAuth 2.0 and PKCE, webhooks, organizations with multiple team members, usage-based billing, and mainnet issuer configuration.</p>
      </article>
    </div>
    </div>
  );
}
