import { activeSatRushRound, satRushDeployment } from "@/lib/satrush";
import { z } from "zod";
import { actionDigest, verifyToken, type JsonValue, type SignatureAlg } from "@tactveil/server";
import { bad, body, forbidden, notFound, route, ApiError } from "@/lib/http";
import { demoProject, ORIGIN } from "@/lib/developer";
import { publishedKeys } from "@/lib/crypto";
import * as flows from "@/lib/flows";
import * as priv from "@/lib/private";
import { jellyById, recentJellies, JELLY_ID } from "@/lib/jellyjelly";
import { approve, checkApprovalRequest, createIdentity, type Identity, type SignedApprovalRequest, type SignedIdentityCard } from "null403";
import { null403Payload, NULL403_ACTION, NULL403_AUDIENCE } from "@/lib/null403";

/**
 * Backend of the public playground. It plays the role of "your backend" for the demo project,
 * using the same library calls the secret-key API uses. Same-origin only.
 */
type Ctx = { params: Promise<{ action: string }> };
const json = z.any();
const MAX_TIP_MINOR = 1_000_000_000n;
const Tip = z.object({
  jellyId: z.string().regex(JELLY_ID),
  to: z.string().min(1).max(64),
  amountMinor: z.string().regex(/^[1-9][0-9]{0,18}$/),
  mint: z.string().max(64),
});

// shortcut: one demo approver key per server instance; a real deployment loads the principal's key from a secret store.
let approver: Identity | null = null;
const demoApprover = () => (approver ??= createIdentity({ role: "principal", label: "tactveil-passkey" }));

type Project = Awaited<ReturnType<typeof demoProject>>["project"];

/** Verify the token for exactly this action and payload, then burn it. */
async function verifyAndConsume(project: Project, token: string, action: string, payload: JsonValue) {
  const digest = actionDigest(project.id, action, payload);
  const { keys } = await publishedKeys();
  const t0 = performance.now();
  let claims;
  try {
    claims = verifyToken(token, { keys, requiredAlgs: project.authz_algs as SignatureAlg[], audience: project.id, action, digest });
  } catch (e) {
    throw new ApiError(401, (e as { code?: string }).code ?? "invalid", (e as Error).message);
  }
  const verifyMs = Math.round((performance.now() - t0) * 100) / 100;
  await flows.consumeAuthorization(project, claims.jti, digest);
  return { valid: true, verifyMs, claims };
}

export const POST = route<Ctx>(
  async (req, ctx) => {
    if (req.headers.get("origin") !== ORIGIN()) throw forbidden("origin_not_allowed", "playground API is same-origin only");
    const { project } = await demoProject();
    const action = (await ctx.params).action;
    switch (action) {
      case "exchange": {
        const b = await body(req, z.object({ code: z.string().max(200) }));
        const r = await flows.exchangeCode(project, b.code);
        return { subject: r.subject, session: r.session, credential: r.credential, device: r.device };
      }
      case "consume": {
        const b = await body(req, z.object({ token: z.string().max(16384), action: z.string().max(64), payload: json }));
        return verifyAndConsume(project, b.token, b.action, b.payload);
      }
      case "satrush-round":
      case "satrush-deploy": {
        const request = action === "satrush-deploy"
          ? await body(req, z.object({ token: z.string().max(16384), payload: satRushDeployment }))
          : null;
        const roundId = await activeSatRushRound().catch(() => null);
        if (!roundId) throw new ApiError(503, "round_unavailable", "No active SatRush round available. Try again shortly.");
        if (!request) return { roundId };
        if (request.payload.roundId !== roundId) throw bad("round_closed", "Round closed. Load a new round and approve again.");
        await verifyAndConsume(project, request.token, "satrush.deploy", request.payload);
        return { accepted: true, submitted: false };
      }
      case "jellies":
        return { posts: await recentJellies(3) };
      case "jelly-tip": {
        // Unofficial JellyJelly demo: check the tip against the live post, then verify and burn the approval. No funds move.
        const b = await body(req, z.object({ token: z.string().max(16384), payload: Tip }));
        const post = await jellyById(b.payload.jellyId);
        if (!post.creators.includes(b.payload.to)) throw bad("recipient_not_on_jelly", "The recipient is not on this jelly");
        if (b.payload.mint !== (post.mint?.id ?? "")) throw bad("mint_mismatch", "The tip token does not match this jelly");
        if (BigInt(b.payload.amountMinor) > MAX_TIP_MINOR) throw bad("amount_too_large", "Tip amount is over the demo limit");
        return { ...(await verifyAndConsume(project, b.token, "tip", b.payload)), sent: false };
      }
      case "null403-approve": {
        // The browser plays the agent. Check its signed request, then the passkey approval of that exact request, then sign the one-time grant.
        const b = await body(req, z.object({ token: z.string().max(16384), request: z.record(z.string(), z.unknown()), agentCard: z.record(z.string(), z.unknown()) }));
        const agent = b.agentCard as unknown as SignedIdentityCard;
        const check = checkApprovalRequest(b.request, { agent });
        if (!check.ok) throw bad("invalid_agent_request", check.reason);
        if (check.request.audience !== NULL403_AUDIENCE) throw bad("wrong_audience", "The request is for another service");
        const payload = null403Payload(b.request as unknown as SignedApprovalRequest);
        const verified = await verifyAndConsume(project, b.token, NULL403_ACTION, payload);
        const grant = approve({ issuer: demoApprover(), request: b.request, agent, ttlSeconds: 300 });
        return { ...verified, grant, issuer: demoApprover().card };
      }
      case "private-verify": {
        const b = await body(req, z.object({ challengeId: z.string().max(100), action: z.string().max(64), payload: json, proof: z.record(z.string(), z.unknown()) }));
        const t0 = performance.now();
        // The playground poll is one vote per member: the backend pins the scope.
        const r = await priv.verifyPrivate(project, { ...b, expectedScope: "playground-poll-1" });
        return { ...r, verifyMs: Math.round(performance.now() - t0) };
      }
      case "private-revoke": {
        const b = await body(req, z.object({ sessionToken: z.string().max(200) }));
        const s = await flows.verifySession(project, b.sessionToken);
        return priv.revoke(project, s.subject);
      }
      default:
        throw notFound();
    }
  },
  { rateLimit: { max: 60, scope: "playground" } },
);
