import type { Metadata } from "next";
import { Page, CodeBlock } from "@/components/Site";

export const metadata: Metadata = { title: "Protocol: Solana verification", description: "Verify Tactveil authorizations inside Solana transactions.", alternates: { canonical: "/protocol" } };

export default function Protocol() {
  return (
    <Page title="Verify authorizations on Solana" lead="For applications that need on-chain enforcement: a Solana program checks a Tactveil issuer signature over the exact action and burns a nullifier in the same transaction as the protected instruction.">
      <p>Built with Anchor 1.2.2 and tested end to end on a local Solana validator: a Tactveil-attested passkey approval is checked and burned on-chain in about 20,600 compute units, and a replay of the same approval is rejected.</p>
      <p>The mainnet program is deployed. Its <a href="https://explorer.solana.com/address/E7ztqP2Hy3BwKsaDc8jRRBFh8GmDhsdoAa53CgaCQXmH">issuer configuration account</a> was <a href="https://explorer.solana.com/tx/3ore2jwBSJ5xNdQyautqKsFQuhk5cYYnDyPPNbmVZbUctEChdFqG9NHQD31EKjkB2QenGeKiusFref3yoHZnC4K8">initialized on mainnet</a>. ML-DSA-65 verification runs off-chain.</p>
      <p>A passkey registered on a localhost client approved one verification through the production API. The <a href="https://explorer.solana.com/tx/tgd3KXVy9Dw5TVxEYyUruTfD1nqKoJFEE4UM5b9sEufiBXL2Lroq9nhhaaLg4AbtptX6EZQkxzJtbDHUVo5hvSp">mainnet transaction</a> finalized at slot 485371551 and created a <a href="https://explorer.solana.com/address/4zxLs3tRjANUHmkDFxPezcEYmwQWpZm5fmiZANAFhNCL">nullifier account</a>. No assets were sent to a recipient.</p>
      <p>At slot 485371674, we simulated the same Ed25519 and verifier instructions in a fresh transaction before expiry. Solana rejected the attempt because the nullifier account was already in use. This simulation has no second transaction signature.</p>
      <h2>How verification works</h2>
      <ol>
        <li>Call <code>attestSolana</code> with the authorization to receive an Ed25519 signature over a 193-byte message. Calling <code>verifyAuthorization</code> first would consume the approval before attestation.</li>
        <li>The transaction contains the native Ed25519 program instruction followed by <code>verify_and_consume</code>.</li>
        <li>The program loads the previous instruction from the instructions sysvar. It requires it to be the Ed25519 program, with exactly one signature whose data lives inside that same instruction. The public key must equal the configured issuer, and the message must equal the expected bytes exactly.</li>
        <li>It checks expiry against the cluster clock and creates a nullifier account derived from the nonce. A second use fails because the account already exists.</li>
      </ol>
      <h2>Message layout</h2>
      <CodeBlock code={`"tactveil/solana-authz/v1"   24 bytes  domain separator
program_id                   32        prevents cross-program replay
cluster_tag                   1        0 localnet, 1 devnet, 2 mainnet
action_digest                32        SHA-256 of project, action, payload
authority                    32        must sign the transaction
recipient                    32        destination account
nonce                        32        nullifier seed
expires_at                    8        i64 little-endian unix seconds`} />
      <h2>What the program rejects</h2>
      <ul>
        <li>A signature-verification instruction for an unrelated message or key, or one that points at data in another instruction.</li>
        <li>Substituted recipients or authorities: both are inside the signed message, and the authority must sign.</li>
        <li>Replays: the nullifier account exists after first use.</li>
        <li>Issuer or admin changes by anyone but the configured admin.</li>
      </ul>
      <h2>What goes on-chain</h2>
      <p>The issuer public key, configuration, action digests and nullifiers. Never personal data, device data, biometric data or private credential secrets.</p>
      <h2>Quantum note</h2>
      <p>Ed25519 signatures and Solana transaction signatures are not quantum-resistant. On-chain verification of ML-DSA is not practical within current compute limits, so the on-chain path carries classical guarantees only.</p>
    </Page>
  );
}
