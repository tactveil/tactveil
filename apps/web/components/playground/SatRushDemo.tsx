"use client";

import { SATRUSH_TILE_COUNT } from "@/lib/satrush-config";
import { useState } from "react";
import { BrandMark } from "../RidgeMark";
import { Button, ErrorNote, Field, inputClass, Verdict } from "../ui";
import { backend, errMsg, usePlayground } from "./context";

export function SatRushDemo() {
  const { client, session } = usePlayground();
  const [roundId, setRoundId] = useState<number | null>(null);
  const [tile, setTile] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  async function run(approve: boolean) {
    setBusy(true);
    setError(null);
    setReceipt(null);
    try {
      if (!approve || !roundId) {
        const round = await backend<{ roundId: number }>("satrush-round", {});
        setRoundId(round.roundId);
        return;
      }
      const payload = { roundId, tile, asset: "USDC", amountMinor: "1000000" };
      const { authorization } = await client.authorize({ action: "satrush.deploy", payload });
      await backend("satrush-deploy", { token: authorization, payload });
      setReceipt(`Round #${roundId}, tile ${tile} · 1 USDC approval consumed. No transaction sent.`);
      setRoundId(null);
    } catch (e) {
      setRoundId(null);
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-2 text-lg font-semibold tracking-[-0.01em] text-ink">
          <BrandMark className="h-7 w-7 text-lavender" />
          Tactveil
        </span>
        <span aria-hidden className="text-xl font-light text-slate">×</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/partners/satrush-logo.png" alt="SatRush" width={478} height={106} className="h-7 w-auto" />
      </div>
      <a className="text-sm underline" href="https://satrush.io/" target="_blank" rel="noopener noreferrer">View SatRush board ↗</a>
      {!session ? <p>Sign in with a passkey above to try it.</p> : (
        <div className="flex flex-wrap items-end gap-3">
          <Button disabled={busy} onClick={() => run(false)}>{roundId ? "Refresh round" : "Load active round"}</Button>
          {roundId && <>
            <Field label={`Round #${roundId} · Tile`}>
              <select className={inputClass} disabled={busy} value={tile} onChange={(event) => setTile(Number(event.target.value))}>
                {Array.from({ length: SATRUSH_TILE_COUNT }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
              </select>
            </Field>
            <Button variant="primary" busy={busy} onClick={() => run(true)}>Approve simulated 1 USDC</Button>
          </>}
        </div>
      )}
      <ErrorNote error={error} />
      {receipt && <Verdict ok>{receipt}</Verdict>}
    </div>
  );
}
