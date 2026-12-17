import type { Metadata } from "next";
import { Page } from "@/components/Site";

export const metadata: Metadata = { title: "Security", description: "Tactveil's security model, guarantees, assumptions and what happens if Tactveil is compromised.", alternates: { canonical: "/security" } };

const MATRIX: [string, string, string, string][] = [
  ["Passkey sign-in", "ES256 / EdDSA (most passkeys)", "Phishing-resistant, origin-bound, replay-protected", "No: classical"],
  ["Passkey sign-in", "ML-DSA-44/65/87 (supporting authenticators)", "Same, with a lattice signature", "Yes, for the assertion"],
  ["Authorization token", "Ed25519 + ML-DSA-65, both required", "Unforgeable unless both schemes break", "Yes (hybrid)"],
  ["Key manifest", "SLH-DSA-SHA2-128s", "Pin one hash-based key to trust rotations", "Yes"],
  ["Private proofs", "Groth16 / BN254 (Semaphore v4)", "Zero-knowledge membership, scoped nullifiers", "No: classical"],
  ["Issuer key storage", "AES-256-GCM, HKDF-derived from a master key", "Keys encrypted at rest, bound to key ID", "Yes (symmetric, 256-bit)"],
  ["Transport", "TLS 1.3, X25519MLKEM768 preferred", "Confidentiality against harvest-now-decrypt-later", "Yes when negotiated"],
  ["Solana verification", "Ed25519 native program", "Atomic on-chain check and nullifier burn", "No: classical"],
];

export default function Security() {
  return (
    <Page title="Security" lead="What Tactveil guarantees, what it assumes, and what an attacker gains at each layer. The full threat model is in THREAT_MODEL.md in the repository.">
      <h2>Security matrix</h2>
      <table>
        <thead><tr><th>Component</th><th>Algorithm</th><th>Guarantee</th><th>Quantum-resistant</th></tr></thead>
        <tbody>{MATRIX.map((r) => <tr key={r.join()}>{r.map((c) => <td key={c}>{c}</td>)}</tr>)}</tbody>
      </table>
      <h2>Controls in place</h2>
      <ul>
        <li>Challenges are random, stored server-side, expire after five minutes, and are deleted by the same statement that reads them.</li>
        <li>Every WebAuthn response is checked for origin, relying-party ID, user verification and signature. Publishable keys only work from origins on the project allowlist.</li>
        <li>Secret keys are 256-bit, shown once, stored as SHA-256, revocable, and refused when sent from a browser.</li>
        <li>Each tenant&apos;s data is scoped by project ID in every query. Codes, sessions, credentials and authorizations from one project are rejected in another (covered by tests).</li>
        <li>Authorizations bind action, payload digest, audience, subject, policy version and expiry, and are consumed atomically.</li>
        <li>Content Security Policy with per-request nonces, HSTS, no MIME sniffing, frame denial, strict referrer policy.</li>
        <li>The dashboard uses Tactveil passkeys, HttpOnly SameSite cookies, and server actions with origin checks.</li>
        <li>Audit events record outcomes without assertions, tokens, witnesses or raw device identifiers.</li>
      </ul>
      <h2>If Tactveil is compromised</h2>
      <p>An attacker controlling Tactveil&apos;s servers and issuer keys could mint authorizations and sessions for any project, link private-credential enrollments to users, and alter group roots. They could not obtain users&apos; passkey private keys or biometric data, which never leave devices, or users&apos; private membership secrets, which stay in browsers. For that reason, applications that cannot accept issuer trust should verify the raw WebAuthn assertion themselves (its challenge commits to the action digest), and pin the SLH-DSA anchor to detect key substitution.</p>
      <h2>Known limitations</h2>
      <ul>
        <li>API and dashboard sign-in limits are shared by instances connected to the same PostgreSQL database.</li>
        <li>A membership proof does not prove a fresh biometric check.</li>
        <li>Device risk depends on browser characteristics that users can change or spoof.</li>
      </ul>
      <h2>Reporting a vulnerability</h2>
      <p>
        {process.env.TACTVEIL_SECURITY_EMAIL ? (
          <>Email <a href={`mailto:${process.env.TACTVEIL_SECURITY_EMAIL}`}>{process.env.TACTVEIL_SECURITY_EMAIL}</a> (also in <a href="/.well-known/security.txt">security.txt</a>). </>
        ) : (
          <>Follow SECURITY.md in the repository. </>
        )}
        Please do not test against other users&apos; projects.
      </p>
    </Page>
  );
}
