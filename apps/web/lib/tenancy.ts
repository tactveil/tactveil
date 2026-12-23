import "server-only";
import { many, one } from "./db";
import { sha256 } from "./crypto";
import { forbidden, unauthorized } from "./http";

export interface Project {
  id: string;
  developer_id: string;
  name: string;
  environment: "test" | "live";
  rp_id: string;
  origins: string[];
  pq_credentials: "prefer" | "require";
  authz_algs: ("Ed25519" | "ML-DSA-65")[];
  authz_ttl_seconds: number;
  policy_version: number;
  device_enabled: boolean;
  device_retention_days: number;
  private_enabled: boolean;
  solana_cluster: string | null;
  solana_program_id: string | null;
  demo: boolean;
  created_at: string;
}

const PK_RE = /^pk_(test|live)_[A-Za-z0-9_-]{16,64}$/;
const SK_RE = /^sk_(test|live)_[A-Za-z0-9_-]{32,96}$/;

/**
 * Browser endpoints: publishable key + the request's Origin must be on the project's allowlist.
 * The same origin list is later enforced inside WebAuthn verification (clientDataJSON.origin).
 */
export async function projectFromPublishable(req: Request, pk: string, cors: Headers): Promise<Project> {
  if (!PK_RE.test(pk)) throw unauthorized("invalid publishable key");
  const project = await one<Project>(
    `SELECT p.* FROM api_keys k JOIN projects p ON p.id = k.project_id
     WHERE k.value = $1 AND k.kind = 'publishable' AND k.revoked_at IS NULL
       AND (k.expires_at IS NULL OR k.expires_at > now())`,
    [pk],
  );
  if (!project) throw unauthorized("invalid publishable key");
  const origin = req.headers.get("origin");
  if (!origin || !project.origins.includes(origin)) {
    throw forbidden("origin_not_allowed", `origin ${origin ?? "(none)"} is not an authorized domain for this project`);
  }
  cors.set("access-control-allow-origin", origin);
  cors.set("access-control-expose-headers", "x-request-id");
  cors.set("vary", "origin");
  return project;
}

/** Server endpoints: Authorization: Bearer sk_... (stored as SHA-256; keys carry 256 bits of entropy). */
export async function projectFromSecret(req: Request): Promise<Project> {
  const auth = req.headers.get("authorization") ?? "";
  const sk = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!SK_RE.test(sk)) throw unauthorized("missing or malformed secret key");
  const row = await one<Project & { key_id: string }>(
    `SELECT p.*, k.id AS key_id FROM api_keys k JOIN projects p ON p.id = k.project_id
     WHERE k.secret_hash = $1 AND k.kind = 'secret' AND k.revoked_at IS NULL
       AND (k.expires_at IS NULL OR k.expires_at > now())`,
    [sha256(sk)],
  );
  if (!row) throw unauthorized("invalid secret key");
  if (!sk.startsWith(`sk_${row.environment}_`)) throw unauthorized("key environment mismatch");
  void many(`UPDATE api_keys SET last_used_at = now() WHERE id = $1`, [row.key_id]).catch(() => {});
  return row;
}

export async function logEvent(
  projectId: string,
  type: string,
  outcome: "success" | "failure",
  subject: string | null = null,
  detail: Record<string, unknown> = {},
): Promise<void> {
  // Never log assertions, tokens, witnesses or raw device identifiers here.
  await many(`INSERT INTO events (project_id, type, outcome, subject, detail) VALUES ($1,$2,$3,$4,$5::text::jsonb)`, [
    projectId,
    type,
    outcome,
    subject,
    JSON.stringify(detail),
  ]);
}
