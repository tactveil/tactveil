"use client";
import { useState } from "react";
import type { AuthorizeResult } from "@tactveil/sdk";
import {
  approvalMatches,
  createAgent,
  createApprovalRequest,
  describeApprovalRequest,
  sha256,
  toHex,
  verifyGrantSignature,
  type Identity,
  type SignedApprovalRequest,
  type SignedGrant,
} from "null403";
import { Button, ErrorNote, Ledger, Verdict } from "../ui";
import { BrandMark } from "../RidgeMark";
import { backend, COSE, errMsg, usePlayground } from "./context";
import { null403Payload, NULL403_ACTION, NULL403_AUDIENCE } from "@/lib/null403";

const REPO = "github.com/acme/payments";

function Lockup() {
  return (
    <div className="flex items-center gap-4" aria-label="Tactveil and NULL403">
      <span className="flex items-center gap-2 text-lg font-semibold tracking-[-0.01em] text-ink">
        <BrandMark className="h-7 w-7 text-lavender" />
        Tactveil
      </span>
      <span aria-hidden className="text-xl font-light text-slate">×</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/partners/null403-logo.svg" alt="NULL403" width={119} height={36} className="h-9 w-auto" />
    </div>
  );
}

/** The demo agent asks to push to a branch its grant does not cover. */
function agentAsks(agent: Identity, branch: string): SignedApprovalRequest {
  return createApprovalRequest({
    agent,
    audience: NULL403_AUDIENCE,
    action: "git.push",
    resource: `${REPO}:refs/heads/${branch}`,
    paramsHash: toHex(sha256(new TextEncoder().encode(`push hotfix to ${branch}`))),
    note: `Push the payment hotfix to ${branch}`,
    ttlSeconds: 300,
  });
}

interface Approved {
  auth: AuthorizeResult;
  agent: Identity;
  signed: SignedApprovalRequest;
}

/** Tactveil × NULL403: an AI agent asks for one action its grant does not allow, and a person answers with a passkey. */
export function Null403Demo() {
  const { client, session } = usePlayground();
  const [pending, setPending] = useState<{ agent: Identity; signed: SignedApprovalRequest } | null>(null);
  const [approved, setApproved] = useState<Approved | null>(null);
  const [checks, setChecks] = useState<{ label: string; ok: boolean; detail: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (label: string, agent: Identity, signed: SignedApprovalRequest, token: string) => {
    setBusy(label);
    try {
      const r = await backend<{ verifyMs: number; grant: SignedGrant }>("null403-approve", { token, request: signed, agentCard: agent.card });
      // The agent checks the answer itself before using it: right request, valid ML-DSA-65 signature.
      if (!approvalMatches(r.grant, signed.request) || !verifyGrantSignature(r.grant)) throw new Error("the grant does not match the request");
      setChecks((c) => [...c, { label, ok: true, detail: `passkey approval consumed (hybrid verify ${r.verifyMs} ms). The agent got a one-time NULL403 grant, checked in your browser.` }]);
    } catch (e) {
      setChecks((c) => [...c, { label, ok: false, detail: `rejected: ${errMsg(e)}` }]);
    } finally {
      setBusy(null);
    }
  };

  const ask = () => {
    setError(null);
    setChecks([]);
    setApproved(null);
    const agent = createAgent("demo-agent");
    setPending({ agent, signed: agentAsks(agent, "main") });
  };

  const approve = async () => {
    if (!pending) return;
    setBusy("approve");
    setError(null);
    try {
      const auth = await client.authorize({ action: NULL403_ACTION, payload: null403Payload(pending.signed) });
      setApproved({ auth, ...pending });
      await submit("Answer the agent", pending.agent, pending.signed, auth.authorization);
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
      <Button variant="primary" onClick={ask}>
        Let the agent ask
      </Button>
      <ErrorNote error={error} />
      {pending && (
        <div className="panel space-y-3 p-4">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-slate">Signed NULL403 approval request</p>
          <ul className="space-y-1 text-sm text-ink">
            {describeApprovalRequest(pending.signed.request).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
          <Button variant="primary" busy={busy === "approve"} disabled={approved !== null} onClick={approve}>
            Approve with passkey
          </Button>
        </div>
      )}
      {approved && (
        <div className="space-y-5">
          <Ledger
            rows={[
              ["Action", approved.signed.request.action],
              ["Resource", approved.signed.request.resource],
              ["Agent", approved.signed.request.agent.id],
              ["Request hash", null403Payload(approved.signed).requestHash.slice(0, 16) + "…"],
              ["Approved with", COSE[approved.auth.credentialAlg] ?? String(approved.auth.credentialAlg)],
            ]}
          />
          <div className="flex flex-wrap gap-3">
            <Button busy={busy === "Replay it"} onClick={() => submit("Replay it", approved.agent, approved.signed, approved.auth.authorization)}>
              Replay it
            </Button>
            <Button
              busy={busy === "Swap the branch"}
              onClick={() => submit("Swap the branch", approved.agent, agentAsks(approved.agent, "release"), approved.auth.authorization)}
            >
              Swap the branch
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
