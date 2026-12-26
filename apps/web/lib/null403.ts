import { canonicalize, sha256, toHex, type SignedApprovalRequest } from "null403";

/**
 * Tactveil × NULL403: a person answers an AI agent's NULL403 approval request with a passkey.
 * Shared by the playground (browser) and its backend, so both derive the same approval payload.
 */
export const NULL403_AUDIENCE = "tactveil-playground";
export const NULL403_ACTION = "null403.approve";

export interface Null403Payload {
  [key: string]: string;
  requestId: string;
  agent: string;
  action: string;
  resource: string;
  /** SHA-256 of the canonical signed request: the passkey approves these exact bytes. */
  requestHash: string;
}

export function null403Payload(signed: SignedApprovalRequest): Null403Payload {
  const r = signed.request;
  return {
    requestId: r.id,
    agent: r.agent.id,
    action: r.action,
    resource: r.resource,
    requestHash: toHex(sha256(new TextEncoder().encode(canonicalize(signed)))),
  };
}
