"use client";
import { useState } from "react";
import { Button, Ledger, Verdict } from "../ui";
import { manifestMessage, verifyManifest, type Manifest, type ManifestCheck as Check } from "./manifest";

interface Run {
  manifest: Manifest;
  genuine: Check;
  tampered: Check;
}

/** Fetches the live key manifest and verifies its SLH-DSA signature here, in this browser. */
export function ManifestCheck() {
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/keys", { cache: "no-store" });
      if (!res.ok) throw new Error(`GET /api/v1/keys answered HTTP ${res.status}`);
      const manifest = (await res.json()).data as Manifest;
      const genuine = verifyManifest(manifest);
      // Flip one bit of the signed bytes: a real signature must stop verifying.
      const altered = manifestMessage(manifest.keys);
      altered[altered.length - 2] ^= 1;
      setRun({ manifest, genuine, tampered: verifyManifest(manifest, altered) });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel p-6 sm:p-8">
      <Button variant="primary" onClick={check} busy={busy} className="!rounded-full !px-5 !py-2.5">
        {run ? "Fetch and verify again" : "Fetch our signing keys and verify them"}
      </Button>
      <div className="mt-6 space-y-4" aria-live="polite">
        {error && <Verdict ok={false}>Could not check: {error}</Verdict>}
        {run && (
          <>
            <Verdict ok={run.genuine.valid}>
              {run.genuine.valid
                ? `The manifest's SLH-DSA-SHA2-128s signature verifies (${run.genuine.ms} ms, @noble/post-quantum in this browser).`
                : "The manifest signature does not verify. Do not trust these keys."}
            </Verdict>
            <Verdict ok={!run.tampered.valid}>
              {!run.tampered.valid ? "One flipped bit in the signed bytes makes the same signature fail, as it must." : "A tampered manifest verified. This is a failure."}
            </Verdict>
            <Ledger
              rows={[
                ["Anchor key", `${run.manifest.anchor.kid} (${run.manifest.anchor.alg})`],
                ["Signature", `${run.genuine.signatureBytes} bytes`],
                ["Signed message", `${run.genuine.messageBytes} bytes`],
                ...run.manifest.keys.map((k): [string, string] => [k.alg, `${k.kid}, ${k.status}`]),
              ]}
            />
          </>
        )}
      </div>
    </div>
  );
}
