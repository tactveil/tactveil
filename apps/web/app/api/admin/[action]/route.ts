import { z } from "zod";
import { body, forbidden, notFound, route } from "@/lib/http";
import { many } from "@/lib/db";
import { rotateSigningKeys, safeEqual, sha256 } from "@/lib/crypto";

/**
 * Operator endpoints for issuer key lifecycle. Disabled unless TACTVEIL_ADMIN_TOKEN is set.
 *   POST /api/admin/rotate-keys                 → new Ed25519 + ML-DSA-65 pair; old kid retired (still verifies)
 *   POST /api/admin/revoke-key  {"kid": "..."}  → kid no longer verifies anywhere
 */
type Ctx = { params: Promise<{ action: string }> };

export const POST = route<Ctx>(
  async (req, ctx) => {
    const expected = process.env.TACTVEIL_ADMIN_TOKEN;
    const given = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
    // Compare digests so length differences do not leak through timing.
    if (!expected || expected.length < 32 || !safeEqual(sha256(given), sha256(expected))) throw forbidden("forbidden", "admin token required");
    switch ((await ctx.params).action) {
      case "rotate-keys":
        return { kid: await rotateSigningKeys() };
      case "revoke-key": {
        const { kid } = await body(req, z.object({ kid: z.string().max(64) }));
        const rows = await many(`UPDATE issuer_keys SET status='revoked' WHERE kid=$1 AND alg IN ('Ed25519','ML-DSA-65') AND status <> 'active' RETURNING alg`, [kid]);
        return { revoked: rows.length };
      }
      default:
        throw notFound();
    }
  },
  { rateLimit: { max: 10, scope: "admin" } },
);
