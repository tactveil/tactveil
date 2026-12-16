import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { many, one } from "./db";
import { randomId, sha256 } from "./crypto";
import { unauthorized } from "./http";
import type { Rp } from "./passkeys";
import type { Project } from "./tenancy";

export const ORIGIN = () => process.env.TACTVEIL_ORIGIN ?? "http://localhost:3000";
export const RP_ID = () => process.env.TACTVEIL_RP_ID ?? new URL(ORIGIN()).hostname;
export const dashboardRp = (): Rp => ({ scope: "", id: RP_ID(), name: "Tactveil", origins: [ORIGIN()], pq: "prefer" });

const COOKIE = "tv_dev";
const SESSION_TTL_MS = 12 * 3600_000;

export interface Developer {
  id: string;
  display_name: string;
}

export async function startDeveloperSession(developerId: string): Promise<void> {
  const token = randomId("dses", 32);
  const expires = new Date(Date.now() + SESSION_TTL_MS);
  await many(`INSERT INTO developer_sessions (token_hash, developer_id, expires_at) VALUES ($1,$2,$3)`, [sha256(token), developerId, expires]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: ORIGIN().startsWith("https://"),
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function endDeveloperSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await many(`DELETE FROM developer_sessions WHERE token_hash=$1`, [sha256(token)]);
  jar.delete(COOKIE);
}

export async function currentDeveloper(): Promise<Developer | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return one<Developer>(
    `SELECT d.id, d.display_name FROM developer_sessions s JOIN developers d ON d.id = s.developer_id
     WHERE s.token_hash=$1 AND s.expires_at > now()`,
    [sha256(token)],
  );
}

export async function requireDeveloper(): Promise<Developer> {
  const d = await currentDeveloper();
  if (!d) throw unauthorized("sign in to the dashboard");
  return d;
}

/** Tenant guard for every dashboard read/write: the project must belong to the signed-in developer. */
export async function ownedProject(developerId: string, projectId: string): Promise<Project> {
  const p = await one<Project>(`SELECT * FROM projects WHERE id=$1 AND developer_id=$2`, [projectId, developerId]);
  if (!p) throw unauthorized("project not found");
  return p;
}

export function newKeyMaterial(env: "test" | "live") {
  return {
    publishable: `pk_${env}_${randomBytes(24).toString("base64url")}`,
    secret: `sk_${env}_${randomBytes(32).toString("base64url")}`,
  };
}

export async function insertKeys(projectId: string, env: "test" | "live", kinds: ("publishable" | "secret")[] = ["publishable", "secret"]) {
  const k = newKeyMaterial(env);
  const out: { publishable?: string; secret?: string } = {};
  for (const kind of kinds) {
    const value = kind === "publishable" ? k.publishable : k.secret;
    await many(
      `INSERT INTO api_keys (id, project_id, kind, value, secret_hash, hint) VALUES ($1,$2,$3,$4,$5,$6)`,
      [randomId("key", 8), projectId, kind, kind === "publishable" ? value : null, kind === "secret" ? sha256(value) : null, value.slice(-4)],
    );
    out[kind] = value;
  }
  return out;
}

// ---------- playground demo project (system owned, clearly marked demo) ----------

const SYSTEM_DEV = "dev_system";

export async function demoProject(): Promise<{ project: Project; publishableKey: string }> {
  let p = await one<Project>(`SELECT * FROM projects WHERE developer_id=$1 AND demo`, [SYSTEM_DEV]);
  if (!p) {
    await many(`INSERT INTO developers (id, display_name) VALUES ($1,'Tactveil playground') ON CONFLICT DO NOTHING`, [SYSTEM_DEV]);
    const id = randomId("prj", 10);
    await many(
      `INSERT INTO projects (id, developer_id, name, environment, rp_id, origins, device_enabled, private_enabled, device_retention_days, demo)
       VALUES ($1,$2,'Tactveil Playground','test',$3,$4,true,true,1,true) ON CONFLICT DO NOTHING`,
      [id, SYSTEM_DEV, RP_ID(), [ORIGIN()]],
    );
    await insertKeys(id, "test", ["publishable"]);
    p = (await one<Project>(`SELECT * FROM projects WHERE developer_id=$1 AND demo`, [SYSTEM_DEV]))!;
  }
  // The demo follows the deployment's configured origin, so moving domains never strands the public demo.
  if (p.rp_id !== RP_ID() || p.origins.length !== 1 || p.origins[0] !== ORIGIN()) {
    p = (await one<Project>(`UPDATE projects SET rp_id=$2, origins=$3 WHERE id=$1 AND demo RETURNING *`, [p.id, RP_ID(), [ORIGIN()]]))!;
  }
  // Playground data is temporary: users older than 24h are deleted.
  void many(`DELETE FROM users WHERE project_id=$1 AND created_at < now() - interval '24 hours'`, [p.id]).catch((e) => console.error("playground cleanup failed", e));
  const key = await one<{ value: string }>(`SELECT value FROM api_keys WHERE project_id=$1 AND kind='publishable' AND revoked_at IS NULL LIMIT 1`, [p.id]);
  return { project: p, publishableKey: key!.value };
}
