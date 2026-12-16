"use client";
import { useState } from "react";
import { ridgePaths } from "./ridge";
import { Button } from "./ui";
import { PlaygroundProvider, backend, errMsg, usePlayground } from "./playground/context";

const INITIAL = "a2c1f8a1ac949a2d56fe4d9354fd229d074f3e38034a40f7e615031a908c453b";

function Ridge({ digest }: { digest: string }) {
  const paths = ridgePaths(digest, { rings: 15, size: 400 });
  return (
    <svg key={digest} viewBox="0 0 400 400" className="tv-ridge h-full w-full text-lavender" aria-hidden fill="none">
      {paths.map((p, i) => (
        <path key={i} d={p.d} pathLength={1} stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" opacity={p.opacity} style={{ animationDelay: `${i * 45}ms` }} />
      ))}
    </svg>
  );
}

function Inner() {
  const { client, session, setSession } = usePlayground();
  const [digest, setDigest] = useState(INITIAL);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    setStatus(null);
    try {
      if (!session) {
        const { code } = await client.signUp({ userName: "Tactveil Playground (temporary)" });
        const r = await backend<{ subject: string; session: { token: string }; credential: { alg: number } }>("exchange", { code });
        setSession({ subject: r.subject, token: r.session.token, credentialAlg: r.credential.alg });
      }
      const payload = { amountMinor: "250000000", asset: "USDC", destination: "7Yb9...Qx2k" };
      const a = await client.authorize({ action: "withdraw", payload });
      await backend("consume", { token: a.authorization, action: "withdraw", payload });
      setDigest(a.digest);
      setStatus({ ok: true, text: `Approved and verified. Ed25519 and ML-DSA-65 both checked; the mark above is drawn from digest ${a.digest.slice(0, 12)}…, not from your fingerprint.` });
    } catch (e) {
      setStatus({ ok: false, text: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-center">
      <div className="relative aspect-square w-full max-w-[min(22rem,48svh)]">
        <div aria-hidden className="absolute inset-[-12%] rounded-full bg-[radial-gradient(closest-side,rgb(111_124_240/0.28),transparent)] blur-2xl" />
        <div aria-hidden className="absolute inset-0 rounded-full border border-lavender/15" />
        <div aria-hidden className="absolute inset-[6%] rounded-full border border-lavender/10" />
        <div className={`absolute inset-[13%] transition-transform duration-700 ${busy ? "scale-95" : "scale-100"}`}>
          <Ridge digest={digest} />
        </div>
        {busy && <div aria-hidden className="absolute inset-0 animate-ping rounded-full border border-lavender/30 [animation-duration:1.8s]" />}
      </div>
      <div className="mt-7 flex flex-col items-center gap-3 text-center">
        <Button onClick={run} busy={busy} variant="primary" className="!rounded-full !px-5 !py-2.5">
          {session ? "Approve another withdrawal" : "Approve a sample withdrawal with your passkey"}
        </Button>
        <p className={`min-h-[2.5rem] max-w-sm text-xs leading-relaxed ${status ? (status.ok ? "text-pass" : "text-fail") : "text-slate"}`} role="status">
          {status?.text ?? "Real passkey, real signatures. It creates a temporary passkey on this device, and nothing biometric leaves it."}
        </p>
      </div>
    </div>
  );
}

export function HeroDemo({ publishableKey }: { publishableKey: string }) {
  return (
    <PlaygroundProvider publishableKey={publishableKey}>
      <Inner />
    </PlaygroundProvider>
  );
}
