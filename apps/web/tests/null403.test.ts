import { describe, expect, it } from "vitest";
import { approve, approvalMatches, createAgent, createApprovalRequest, createIdentity, verifyGrantSignature } from "null403";
import { null403Payload, NULL403_AUDIENCE } from "../lib/null403";

const ask = (agent = createAgent("demo-agent"), resource = "github.com/acme/payments:refs/heads/main") =>
  createApprovalRequest({ agent, audience: NULL403_AUDIENCE, action: "git.push", resource, ttlSeconds: 300 });

describe("Tactveil × NULL403 approval payload", () => {
  it("binds the passkey approval to the exact signed request", () => {
    const agent = createAgent("demo-agent");
    const signed = ask(agent);
    const p = null403Payload(signed);
    expect(p).toMatchObject({ requestId: signed.request.id, agent: signed.request.agent.id, action: "git.push" });
    expect(p.requestHash).toMatch(/^[0-9a-f]{64}$/);
    expect(null403Payload(structuredClone(signed))).toEqual(p);
    expect(null403Payload(ask(agent, "github.com/acme/payments:refs/heads/release")).requestHash).not.toBe(p.requestHash);
  });

  it("yields a one-time grant the agent can check", () => {
    const agent = createAgent("demo-agent");
    const signed = ask(agent);
    const grant = approve({ issuer: createIdentity({ role: "principal" }), request: signed, agent: agent.card });
    expect(approvalMatches(grant, signed.request)).toBe(true);
    expect(verifyGrantSignature(grant)).toBe(true);
    expect(approvalMatches(grant, ask(agent).request)).toBe(false);
  });
});
