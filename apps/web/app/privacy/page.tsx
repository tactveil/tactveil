import type { Metadata } from "next";
import { Page } from "@/components/Site";

export const metadata: Metadata = { title: "Privacy", alternates: { canonical: "/privacy" } };

export default function Privacy() {
  return (
    <Page title="Privacy" lead="What Tactveil collects, why, and for how long. Every line describes what the software actually does.">
      <h2>What Tactveil never receives</h2>
      <ul>
        <li>Fingerprints, face images or any biometric template. Biometric matching happens on the user&apos;s device.</li>
        <li>Passkey private keys.</li>
        <li>Private membership secrets, which are generated and kept in the user&apos;s browser.</li>
      </ul>
      <h2>What Tactveil stores</h2>
      <table>
        <thead><tr><th>Data</th><th>Why</th><th>Retention</th></tr></thead>
        <tbody>
          <tr><td>Passkey public keys, credential IDs, algorithm, counters</td><td>To verify sign-ins</td><td>Until revoked or the user is deleted</td></tr>
          <tr><td>Application-scoped user ID (random)</td><td>To identify a user within one project</td><td>Until deleted</td></tr>
          <tr><td>Sessions (hashed tokens)</td><td>To keep users signed in</td><td>Expiry, 7 days by default</td></tr>
          <tr><td>Device hashes (HMAC, per project)</td><td>Optional risk signal, with consent</td><td>Project setting, 30 days by default</td></tr>
          <tr><td>Private-credential commitments</td><td>To build the membership group</td><td>Until the user is deleted (then zeroed)</td></tr>
          <tr><td>Audit events (type, outcome, time, user ID)</td><td>Security monitoring for the project owner</td><td>Until the project is deleted</td></tr>
        </tbody>
      </table>
      <p>Tactveil does not store email addresses or names of end users. The name passed to <code>signUp</code> goes only to the authenticator.</p>
      <h2>Who sees what</h2>
      <ul>
        <li><strong>Tactveil</strong> sees which user approved which action, and which user enrolled which private commitment.</li>
        <li><strong>Application developers</strong> see their own users&apos; IDs, credentials, events and verified authorizations. For private proofs they see only a nullifier, not which member proved.</li>
        <li><strong>Blockchain observers</strong>, when on-chain verification is used, see action digests, nullifiers and the issuer key. They see no personal data.</li>
        <li>A zero-knowledge proof does not hide IP addresses, timing, or values the application sends outside the proof.</li>
      </ul>
      <h2>Your rights</h2>
      <p>Project owners can export or delete any end user&apos;s data from the dashboard. Developers can delete projects, which deletes all associated data.</p>
      {process.env.TACTVEIL_CONTACT_EMAIL && (
        <>
          <h2>Contact</h2>
          <p>Questions about this page: <a href={`mailto:${process.env.TACTVEIL_CONTACT_EMAIL}`}>{process.env.TACTVEIL_CONTACT_EMAIL}</a>.</p>
        </>
      )}
    </Page>
  );
}
