"use client";
import { useEffect, useState } from "react";
import type { AuthorizeResult } from "@tactveil/sdk";
import { Button, ErrorNote, Field, Ledger, Verdict, inputClass } from "../ui";
import { BrandMark } from "../RidgeMark";
import { backend, COSE, errMsg, usePlayground } from "./context";

/** Tactveil × JellyJelly lockup. JellyJelly's wordmark, recoloured for a dark background. */
function Lockup() {
  return (
    <div className="flex items-center gap-4" aria-label="Tactveil and JellyJelly">
      <span className="flex items-center gap-2 text-lg font-semibold tracking-[-0.01em] text-ink">
        <BrandMark className="h-7 w-7 text-lavender" />
        Tactveil
      </span>
      <span aria-hidden className="text-xl font-light text-slate">×</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/partners/jellyjelly-logo.svg" alt="JellyJelly" width={100} height={30} className="h-[30px] w-auto" />
    </div>
  );
}

interface JellyPost {
  id: string;
  title: string;
  creators: string[];
  thumbnail: string | null;
  mint: { id: string; symbol: string } | null;
}
type TipPayload = { jellyId: string; to: string; amountMinor: string; mint: string };

/** Tactveil × JellyJelly: tip a creator on a live JellyJelly post, approved with a passkey. No funds move. */
export function JellyDemo() {
  const { client, session } = usePlayground();
  const [posts, setPosts] = useState<JellyPost[] | null>(null);
  const [amount, setAmount] = useState("5000000");
  const [approved, setApproved] = useState<{ auth: AuthorizeResult; payload: TipPayload; post: JellyPost } | null>(null);
  const [checks, setChecks] = useState<{ label: string; ok: boolean; detail: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    backend<{ posts: JellyPost[] }>("jellies", {}).then((r) => setPosts(r.posts), (e) => setError(`Could not load JellyJelly posts: ${errMsg(e)}`));
  }, []);

  const submit = async (label: string, payload: TipPayload, token: string) => {
    setBusy(label);
    try {
      const r = await backend<{ verifyMs: number }>("jelly-tip", { token, payload });
      setChecks((c) => [...c, { label, ok: true, detail: `accepted and consumed (hybrid verify ${r.verifyMs} ms). Demo only: no funds moved.` }]);
    } catch (e) {
      setChecks((c) => [...c, { label, ok: false, detail: `rejected: ${errMsg(e)}` }]);
    } finally {
      setBusy(null);
    }
  };

  const approve = async (post: JellyPost) => {
    setBusy(post.id);
    setError(null);
    setChecks([]);
    try {
      const payload: TipPayload = { jellyId: post.id, to: post.creators[0], amountMinor: amount, mint: post.mint?.id ?? "" };
      const auth = await client.authorize({ action: "tip", payload });
      setApproved({ auth, payload, post });
      await submit("Send the approved tip", payload, auth.authorization);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  if (!session)
    return (
      <div className="space-y-5">
        <Lockup />
        <p className="text-sm text-slate">Create or sign in with a passkey above first.</p>
      </div>
    );

  return (
    <div className="space-y-5">
      <Lockup />
      <Field label="Tip amount (minor units, string)">
        <input className={`${inputClass} max-w-xs`} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" />
      </Field>
      <ErrorNote error={error} />
      {!posts && !error && <p className="text-sm text-slate">Loading live posts from JellyJelly…</p>}
      {posts && posts.length === 0 && <p className="text-sm text-slate">JellyJelly returned no tippable posts right now.</p>}
      {posts && posts.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-3">
          {posts.map((p) => (
            <li key={p.id} className="panel overflow-hidden p-3">
              {p.thumbnail && (
                // External image from JellyJelly's CDN; next/image would need a remote pattern for one demo.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.thumbnail} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-lg bg-raised object-cover" />
              )}
              <p className="mt-3 line-clamp-2 text-sm text-ink">{p.title}</p>
              <p className="mt-1 font-mono text-xs text-slate">
                @{p.creators[0]}
                {p.mint && ` · tips in ${p.mint.symbol}`}
              </p>
              <Button variant="primary" className="mt-3 w-full" busy={busy === p.id} disabled={!amount} onClick={() => approve(p)}>
                Approve tip with passkey
              </Button>
            </li>
          ))}
        </ul>
      )}
      {approved && (
        <div className="space-y-5">
          <Ledger
            rows={[
              ["Action", "tip"],
              ["Jelly", approved.payload.jellyId],
              ["To", `@${approved.payload.to}`],
              ["Amount", `${approved.payload.amountMinor} minor units of ${approved.post.mint?.symbol ?? "?"}`],
              ["Approved with", COSE[approved.auth.credentialAlg] ?? String(approved.auth.credentialAlg)],
            ]}
          />
          <div className="flex flex-wrap gap-3">
            <Button busy={busy === "Replay it"} onClick={() => submit("Replay it", approved.payload, approved.auth.authorization)}>Replay it</Button>
            <Button busy={busy === "Raise the amount"} onClick={() => submit("Raise the amount", { ...approved.payload, amountMinor: String(Number(approved.payload.amountMinor) * 10) }, approved.auth.authorization)}>
              Raise the amount
            </Button>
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
