import { publishedKeys } from "@/lib/crypto";
import { one } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  let ready = false;
  try {
    const db = await one<{ ok: number }>("SELECT 1 AS ok");
    const { keys, manifestSignature } = await publishedKeys();
    const active = keys.filter((key) => key.status === "active");
    ready = db?.ok === 1 && !!manifestSignature && active.some((ed) =>
      ed.alg === "Ed25519" && active.some((pq) => pq.alg === "ML-DSA-65" && pq.kid === ed.kid)
    );
  } catch {
    // Never return database errors or issuer configuration to anonymous callers.
  }
  return Response.json({ status: ready ? "ok" : "unavailable" }, {
    status: ready ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
