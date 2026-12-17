import { z } from "zod";
import { actionDigest, verifyToken, type SignatureAlg } from "@tactveil/server";
import { body, forbidden, notFound, route, ApiError } from "@/lib/http";
import { demoProject, ORIGIN } from "@/lib/developer";
import { publishedKeys } from "@/lib/crypto";
import * as flows from "@/lib/flows";
import * as priv from "@/lib/private";

/**
 * Backend of the public playground. It plays the role of "your backend" for the demo project,
 * using the same library calls the secret-key API uses. Same-origin only.
 */
type Ctx = { params: Promise<{ action: string }> };
const json = z.any();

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
        const digest = actionDigest(project.id, b.action, b.payload);
        const { keys } = await publishedKeys();
        const t0 = performance.now();
        let claims;
        try {
          claims = verifyToken(b.token, { keys, requiredAlgs: project.authz_algs as SignatureAlg[], audience: project.id, action: b.action, digest });
        } catch (e) {
          throw new ApiError(401, (e as { code?: string }).code ?? "invalid", (e as Error).message);
        }
        const verifyMs = Math.round((performance.now() - t0) * 100) / 100;
        await flows.consumeAuthorization(project, claims.jti, digest);
        return { valid: true, verifyMs, claims };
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
