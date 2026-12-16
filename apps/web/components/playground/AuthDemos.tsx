"use client";
import { useEffect, useState } from "react";
import { Tactveil, type AuthorizeResult } from "@tactveil/sdk";
import { Button, ErrorNote, Field, Ledger, Verdict, inputClass } from "../ui";
import { backend, COSE, errMsg, isPq, usePlayground } from "./context";
import { decodeClaims, verifyTokenInBrowser, type IndependentResult } from "./tva-verify";

interface ExchangeResult {
  subject: string;
  session: { token: string; expiresAt: string };
  credential: { id: string; alg: number; userVerified: boolean };
  device: { risk: string; reason: string; confidence: number } | null;
}

export function PasskeyDemo() {
  const { client, session, setSession } = usePlayground();
  const [busy, setBusy] = useState<"up" | "in" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExchangeResult | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);

  useEffect(() => {
    Tactveil.capabilities().then((c) => setSupported(c.webauthn), () => setSupported(false));
  }, []);

  const run = async (mode: "up" | "in") => {
    setBusy(mode);
    setError(null);
    try {
      const { code } = mode === "up" ? await client.signUp({ userName: "Tactveil Playground (temporary)" }) : await client.signIn();
      const r = await backend<ExchangeResult>("exchange", { code });
      setResult(r);
      setSession({ subject: r.subject, token: r.session.token, credentialAlg: r.credential.alg });
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  if (supported === false) return <ErrorNote error="This browser does not support passkeys (WebAuthn). Try a current Chrome, Safari, Edge or Firefox." />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" busy={busy === "up"} onClick={() => run("up")}>Create a temporary passkey</Button>
        <Button busy={busy === "in"} onClick={() => run("in")}>Sign in with it</Button>
      </div>
      <ErrorNote error={error} />
      {result && (
        <>
          <Verdict ok>Signed in. The backend exchanged the one-time code for a session.</Verdict>
          <Ledger
            rows={[
              ["Subject", result.subject],
              ["Credential algorithm", `${COSE[result.credential.alg] ?? result.credential.alg}${isPq(result.credential.alg) ? " (post-quantum)" : " (classical, not quantum-resistant)"}`],
              ["User verification", result.credential.userVerified ? "UV flag set by authenticator" : "not set"],
              ["Session expires", new Date(result.session.expiresAt).toLocaleString()],
            ]}
          />
          <p className="text-xs text-slate">
            UV means your authenticator verified you locally (biometric, PIN or pattern). WebAuthn does not tell the server which method was used, and no biometric data leaves your device.
          </p>
        </>
      )}
      {!result && session && <p className="text-sm text-slate">Signed in as {session.subject}.</p>}
    </div>
  );
}

const PAYLOAD_DEFAULT = { amountMinor: "250000000", asset: "USDC", destination: "7Yb9...Qx2k" };

export function VerifyDemo() {
  const { client, session } = usePlayground();
  const [amount, setAmount] = useState(PAYLOAD_DEFAULT.amountMinor);
  const [destination, setDestination] = useState(PAYLOAD_DEFAULT.destination);
  const [auth, setAuth] = useState<AuthorizeResult | null>(null);
  const [payload, setPayload] = useState<Record<string, string> | null>(null);
  const [independent, setIndependent] = useState<IndependentResult[] | null>(null);
  const [checks, setChecks] = useState<{ label: string; ok: boolean; detail: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const approve = async () => {
    setBusy("approve");
    setError(null);
    setChecks([]);
    setIndependent(null);
    try {
      const p = { amountMinor: amount, asset: "USDC", destination };
      const a = await client.authorize({ action: "withdraw", payload: p });
      setAuth(a);
      setPayload(p);
      setIndependent(await verifyTokenInBrowser(a.authorization));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  const submit = async (label: string, p: Record<string, string>) => {
    if (!auth) return;
    setBusy(label);
    try {
      const r = await backend<{ verifyMs: number }>("consume", { token: auth.authorization, action: "withdraw", payload: p });
      setChecks((c) => [...c, { label, ok: true, detail: `accepted and consumed (hybrid verify ${r.verifyMs} ms)` }]);
    } catch (e) {
      setChecks((c) => [...c, { label, ok: false, detail: `rejected: ${errMsg(e)}` }]);
    } finally {
      setBusy(null);
    }
  };

  if (!session) return <p className="text-sm text-slate">Create or sign in with a passkey above first.</p>;
  const claims = auth ? decodeClaims(auth.authorization) : null;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (minor units, string)">
          <input className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 18))} inputMode="numeric" />
        </Field>
        <Field label="Destination">
          <input className={inputClass} value={destination} onChange={(e) => setDestination(e.target.value.slice(0, 64))} />
        </Field>
      </div>
      <Button variant="primary" busy={busy === "approve"} onClick={approve}>Approve withdrawal with passkey</Button>
      <ErrorNote error={error} />
      {auth && claims && payload && (
        <div className="space-y-5">
          <Ledger
            rows={[
              ["Action", String(claims.act)],
              ["Action digest", String(claims.dig)],
              ["Signatures", "Ed25519 + ML-DSA-65 (both required)"],
              ["Token size", `${auth.authorization.length} bytes`],
              ["Expires", new Date(Number(claims.exp) * 1000).toLocaleTimeString()],
              ["Approved with", COSE[auth.credentialAlg] ?? String(auth.credentialAlg)],
            ]}
          />
          {independent && (
            <div className="space-y-1.5">
              <p className="text-sm text-silver">Checked again in this browser with @noble (independent of the server&apos;s OpenSSL):</p>
              {independent.map((r) => (
                <Verdict key={r.alg} ok={r.valid}>
                  {r.alg}: {r.valid ? "valid" : "invalid"} ({r.signatureBytes}-byte signature, {r.publicKeyBytes}-byte key, {r.ms} ms)
                </Verdict>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <Button busy={busy === "Submit as approved"} onClick={() => submit("Submit as approved", payload)}>Submit as approved</Button>
            <Button busy={busy === "Replay the same authorization"} onClick={() => submit("Replay the same authorization", payload)}>Replay it</Button>
            <Button busy={busy === "Change the destination"} onClick={() => submit("Change the destination", { ...payload, destination: "Attacker1111111111111111111111111" })}>Change the destination</Button>
          </div>
          <div className="space-y-1.5">
            {checks.map((c, i) => (
              <Verdict key={i} ok={c.ok}>
                {c.label}: {c.detail}
              </Verdict>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function DeviceDemo() {
  const { consentClient, setSession } = usePlayground();
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExchangeResult["device"] | undefined>(undefined);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const { code } = await consentClient.signIn();
      const r = await backend<ExchangeResult>("exchange", { code });
      setSession({ subject: r.subject, token: r.session.token, credentialAlg: r.credential.alg });
      setResult(r.device);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <label className="flex max-w-prose items-start gap-3 text-sm text-silver">
        <input type="checkbox" className="mt-1 accent-lavender" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          I agree to a browser-characteristics check for this sign-in. Tactveil stores only a keyed hash scoped to the playground project, deletes it after 1 day, and uses it as a risk signal, never to sign you in.
        </span>
      </label>
      <Button variant="primary" disabled={!consent} busy={busy} onClick={run}>Sign in with device check</Button>
      <ErrorNote error={error} />
      {result === null && <p className="text-sm text-slate">No device signal was recorded.</p>}
      {result && (
        <>
          <Verdict ok={result.risk === "low"}>
            Risk {result.risk}: {result.reason.replace(/_/g, " ")}
          </Verdict>
          <Ledger
            rows={[
              ["Identifier confidence", `${Math.round(result.confidence * 100)}% (FingerprintJS open source estimate)`],
              ["Stored", "HMAC-SHA256(project key, visitorId), never the raw identifier"],
              ["Used for", "step-up and new-device alerts only"],
            ]}
          />
          <p className="text-xs text-slate">Sign in from another browser with the same passkey (for example, a synced passkey) to see an elevated risk result.</p>
        </>
      )}
    </div>
  );
}
