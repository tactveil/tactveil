"use client";
import { useEffect, useState } from "react";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import type { PrivateAuthorizeResult } from "@tactveil/sdk";
import { Button, ErrorNote, Field, Ledger, Verdict, inputClass } from "../ui";
import { backend, errMsg, usePlayground } from "./context";

const ms = (t0: number) => `${(performance.now() - t0).toFixed(1)} ms`;

// ------------------------------------------------------------------ private ZK

interface SemaphoreProofView {
  merkleTreeDepth: number;
  merkleTreeRoot: string;
  nullifier: string;
  message: string;
  scope: string;
  points: string[];
}

export function PrivateDemo() {
  const { client, session } = usePlayground();
  const [enrolled, setEnrolled] = useState(false);
  const [proof, setProof] = useState<PrivateAuthorizeResult | null>(null);
  const [checks, setChecks] = useState<{ label: string; ok: boolean; detail: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    client.hasPrivateCredential().then(setEnrolled, () => setEnrolled(false));
  }, [client]);

  const step = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  const enroll = () => step("enroll", async () => {
    await client.enrollPrivate();
    setEnrolled(true);
  });

  const prove = () => step("prove", async () => {
    setChecks([]);
    setProof(await client.privateAuthorize({ action: "vote", payload: { proposal: "playground-1", choice: "yes" }, scope: "playground-poll-1" }));
  });

  const submit = (label: string, p: PrivateAuthorizeResult) => step(label, async () => {
    try {
      const r = await backend<{ verifyMs: number; rootVersion: number }>("private-verify", p);
      setChecks((c) => [...c, { label, ok: true, detail: `valid (verified in ${r.verifyMs} ms against root version ${r.rootVersion})` }]);
    } catch (e) {
      setChecks((c) => [...c, { label, ok: false, detail: `rejected: ${errMsg(e)}` }]);
    }
  });

  const tampered = (p: PrivateAuthorizeResult): PrivateAuthorizeResult => {
    const pr = p.proof as SemaphoreProofView;
    const points = [...pr.points];
    points[0] = (BigInt(points[0]) + 1n).toString();
    return { ...p, proof: { ...pr, points } };
  };

  const revoke = () => step("revoke", async () => {
    if (!session) throw new Error("sign in first");
    const r = await backend<{ revoked: number; version?: number }>("private-revoke", { sessionToken: session.token });
    setChecks((c) => [...c, { label: "Revoke my private credential", ok: true, detail: `${r.revoked} revoked, new root version ${r.version ?? "-"}` }]);
  });

  if (!session) return <p className="text-sm text-slate">Create or sign in with a passkey above first.</p>;
  const view = proof?.proof as SemaphoreProofView | undefined;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <Button variant={enrolled ? "secondary" : "primary"} busy={busy === "enroll"} onClick={enroll}>
          {enrolled ? "Enroll another private credential" : "Enroll a private credential"}
        </Button>
        <Button variant={enrolled ? "primary" : "secondary"} disabled={!enrolled} busy={busy === "prove"} onClick={prove}>Generate proof: vote yes</Button>
      </div>
      <p className="text-xs text-slate">
        Enrollment asks for your passkey, then registers only a commitment. The membership secret is generated and kept in this browser. The first proof downloads about 1.5 MB of proving files.
      </p>
      <ErrorNote error={error} />
      {proof && view && (
        <div className="space-y-5">
          <Ledger
            rows={[
              ["Proof system", "Semaphore v4, Groth16 over BN254"],
              ["Proof size", `${proof.metrics.proofBytes} bytes (JSON)`],
              ["Proving time", `${proof.metrics.provingMs} ms in this browser`],
              ["Anonymity set", `${proof.metrics.groupSize} members${proof.metrics.groupSize < 3 ? " (too small to be anonymous)" : ""}`],
              ["Public: Merkle root", view.merkleTreeRoot],
              ["Public: nullifier", view.nullifier],
              ["Public: message", view.message],
              ["Public: scope", view.scope],
            ]}
          />
          <div className="flex flex-wrap gap-3">
            <Button busy={busy === "Submit a tampered copy"} onClick={() => submit("Submit a tampered copy", tampered(proof))}>Submit a tampered copy</Button>
            <Button busy={busy === "Submit the proof"} onClick={() => submit("Submit the proof", proof)}>Submit the proof</Button>
            <Button busy={busy === "Replay the same proof"} onClick={() => submit("Replay the same proof", proof)}>Replay it</Button>
            <Button variant="danger" busy={busy === "revoke"} onClick={revoke}>Revoke my credential</Button>
          </div>
          <div className="space-y-1.5">
            {checks.map((c, i) => (
              <Verdict key={i} ok={c.ok}>
                {c.label}: {c.detail}
              </Verdict>
            ))}
          </div>
          <p className="text-xs text-slate">
            After you vote once, a new proof in the same poll is rejected because its nullifier repeats. After you revoke, new proofs fail because your leaf is gone from the group, and older roots are no longer accepted.
          </p>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ ML-DSA

export function PqSignatureDemo() {
  const [message, setMessage] = useState("Approve transfer of 250 USDC to 7Yb9...Qx2k");
  const [state, setState] = useState<{ pk: Uint8Array; sig: Uint8Array; signed: string; rows: [string, string][] } | null>(null);
  const [check, setCheck] = useState<{ valid: boolean; time: string } | null>(null);
  // Verification runs in the event that changed the inputs (sign, or each keystroke after signing).
  const verifyNow = (m: string, st: { pk: Uint8Array; sig: Uint8Array }) => {
    const t0 = performance.now();
    const valid = ml_dsa65.verify(st.sig, new TextEncoder().encode(m), st.pk);
    setCheck({ valid, time: ms(t0) });
  };
  const onMessage = (m: string) => {
    setMessage(m);
    if (state) verifyNow(m, state);
  };

  const sign = () => {
    let t0 = performance.now();
    const kp = ml_dsa65.keygen();
    const keygen = ms(t0);
    t0 = performance.now();
    const sig = ml_dsa65.sign(new TextEncoder().encode(message), kp.secretKey);
    const signTime = ms(t0);
    verifyNow(message, { pk: kp.publicKey, sig });
    setState({
      pk: kp.publicKey,
      sig,
      signed: message,
      rows: [
        ["Algorithm", "ML-DSA-65 (FIPS 204), @noble/post-quantum"],
        ["Public key", `${kp.publicKey.length} bytes`],
        ["Signature", `${sig.length} bytes`],
        ["Key generation", keygen],
        ["Signing", signTime],
      ],
    });
  };

  return (
    <div className="space-y-5">
      <Field label="Message" hint="Edit it after signing: verification re-runs on every change.">
        <input className={inputClass} value={message} onChange={(e) => onMessage(e.target.value)} />
      </Field>
      <Button variant="primary" onClick={sign}>Generate key and sign</Button>
      {state && (
        <>
          <Ledger rows={[...state.rows, ["Verification", check?.time ?? "-"]]} />
          {check && (
            <Verdict ok={check.valid}>{check.valid ? "Signature valid for this message." : "Signature invalid: the message differs from the one that was signed."}</Verdict>
          )}
        </>
      )}
      <p className="text-xs text-slate">Ephemeral test key, generated in this browser and discarded on reload.</p>
    </div>
  );
}

// ------------------------------------------------------------------ ML-KEM

export function PqKemDemo() {
  const [rows, setRows] = useState<[string, string][] | null>(null);
  const [match, setMatch] = useState<boolean | null>(null);
  const [tamper, setTamper] = useState<boolean | null>(null);

  const run = () => {
    let t0 = performance.now();
    const { publicKey, secretKey } = ml_kem768.keygen();
    const keygen = ms(t0);
    t0 = performance.now();
    const { cipherText, sharedSecret } = ml_kem768.encapsulate(publicKey);
    const enc = ms(t0);
    t0 = performance.now();
    const decapsulated = ml_kem768.decapsulate(cipherText, secretKey);
    const dec = ms(t0);
    const fp = (b: Uint8Array) => bytesToHex(sha256(b)).slice(0, 16);
    const bad = cipherText.slice();
    bad[0] ^= 1;
    const wrong = ml_kem768.decapsulate(bad, secretKey);
    setMatch(fp(sharedSecret) === fp(decapsulated));
    setTamper(fp(wrong) !== fp(sharedSecret));
    setRows([
      ["Algorithm", "ML-KEM-768 (FIPS 203), @noble/post-quantum"],
      ["Encapsulation key", `${publicKey.length} bytes`],
      ["Ciphertext", `${cipherText.length} bytes`],
      ["Shared secret", `${sharedSecret.length} bytes, fingerprint ${fp(sharedSecret)}…`],
      ["Key generation", keygen],
      ["Encapsulate", enc],
      ["Decapsulate", dec],
    ]);
  };

  return (
    <div className="space-y-5">
      <Button variant="primary" onClick={run}>Run encapsulation and decapsulation</Button>
      {rows && (
        <>
          <Ledger rows={rows} />
          {match !== null && <Verdict ok={match}>{match ? "Both sides derived the same shared secret." : "Shared secrets differ."}</Verdict>}
          {tamper !== null && <Verdict ok={tamper}>{tamper ? "A ciphertext with one flipped bit yields an unrelated secret (implicit rejection)." : "Tampered ciphertext was not detected."}</Verdict>}
        </>
      )}
      <p className="text-xs text-slate">
        This shows key establishment only. It is not an authenticated channel. In production, ML-KEM protects traffic inside TLS 1.3 using the X25519MLKEM768 hybrid group.
      </p>
    </div>
  );
}

// ------------------------------------------------------------------ Solana

export function SolanaDemo({ programId, cluster }: { programId: string | null; cluster: string }) {
  if (!programId) {
    return (
      <div className="space-y-3 text-sm text-silver">
        <Verdict ok={false}>Unavailable: no verifier program is deployed for this environment yet.</Verdict>
        <p>
          The Anchor program source (authorization registry, Ed25519 instruction introspection, nullifier accounts) is in <code className="font-mono text-xs">programs/tactveil-authorization</code>. It is verified on a local validator but not deployed to a public cluster yet, so there is nothing to submit here. Nothing on this page is simulated.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-3 text-sm text-silver">
      <Ledger rows={[["Program", programId], ["Network", cluster]]} />
      <a className="text-lavender underline underline-offset-4" href={`https://explorer.solana.com/address/${programId}?cluster=${cluster}`} rel="noreferrer" target="_blank">
        Open in Solana Explorer
      </a>
    </div>
  );
}
