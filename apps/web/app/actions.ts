"use server";
import { headers } from "next/headers";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { many, one } from "@/lib/db";
import { randomId } from "@/lib/crypto";
import { ApiError, clientIp, limit } from "@/lib/http";
import { authenticationOptions, registrationOptions, verifyAssertion, verifyRegistration } from "@/lib/passkeys";
import { dashboardRp, endDeveloperSession, insertKeys, ownedProject, requireDeveloper, startDeveloperSession } from "@/lib/developer";
import { logEvent } from "@/lib/tenancy";
import * as priv from "@/lib/private";

export type Result<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

/** Server actions return errors as values: thrown errors are redacted in production builds. */
async function act<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, error: e.message, code: e.code };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
    console.error(JSON.stringify({ level: "error", where: "server-action", error: String(e), stack: (e as Error)?.stack }));
    return { ok: false, error: "Something went wrong on our side. Try again." };
  }
}

// ---------------- developer sign up / sign in (passkeys on Tactveil's own RP) ----------------

function authAction<T>(fn: () => Promise<T>) {
  return act(async () => {
    await limit("dashboard-auth", clientIp({ headers: await headers() }), 120);
    return fn();
  });
}

export async function developerSignupOptions(displayName: string) {
  return authAction(async () => {
    const name = z.string().trim().min(1).max(64).parse(displayName);
    const user = { id: randomId("dev"), handle: randomBytes(32).toString("base64url"), label: name };
    return registrationOptions(dashboardRp(), user, [], { payload: { name, handle: user.handle } });
  });
}

export async function developerSignupVerify(challengeId: string, response: RegistrationResponseJSON) {
  return authAction(async () => {
    const v = await verifyRegistration(dashboardRp(), challengeId, response);
    const { name } = v.challenge.payload as { name: string };
    const devId = v.challenge.user_id!;
    await many(`INSERT INTO developers (id, display_name) VALUES ($1,$2)`, [devId, name]);
    await many(
      `INSERT INTO developer_credentials (id, developer_id, public_key, counter, transports, alg) VALUES ($1,$2,$3,$4,$5,$6)`,
      [v.credential.id, devId, Buffer.from(v.credential.publicKey), v.credential.counter, v.credential.transports, v.credential.alg],
    );
    await startDeveloperSession(devId);
    return { developerId: devId };
  });
}

export async function developerLoginOptions() {
  return authAction(() => authenticationOptions(dashboardRp(), "authenticate"));
}

export async function developerLoginVerify(challengeId: string, response: AuthenticationResponseJSON) {
  return authAction(async () => {
    const v = await verifyAssertion(dashboardRp(), "authenticate", challengeId, response, (id) =>
      one(`SELECT id, developer_id AS user_id, public_key, counter, transports, alg FROM developer_credentials WHERE id=$1`, [id]),
    );
    await many(`UPDATE developer_credentials SET counter=$1, last_used_at=now() WHERE id=$2`, [v.newCounter, v.stored.id]);
    await startDeveloperSession(v.stored.user_id);
    return { developerId: v.stored.user_id };
  });
}

export async function developerLogout() {
  return act(() => endDeveloperSession());
}

// ---------------- projects ----------------

const origin = z
  .string()
  .trim()
  .url()
  .refine((o) => new URL(o).origin === o, "use an origin like https://app.example.com (no path or trailing slash)")
  .refine((o) => o.startsWith("https://") || /^http:\/\/([a-z0-9-]+\.)*localhost(:\d+)?$/.test(o), "origins must be https (http is allowed for localhost only)");

const newProject = z.object({
  name: z.string().trim().min(1).max(64),
  environment: z.enum(["test", "live"]),
  origins: z.array(origin).min(1).max(20),
});

/** The relying-party ID must be each origin's host or a parent domain of it (WebAuthn rule). */
function rpIdFor(origins: string[], requested?: string): string {
  const hosts = origins.map((o) => new URL(o).hostname);
  const rpId = (requested ?? hosts[0]).toLowerCase();
  for (const h of hosts) {
    if (h !== rpId && !h.endsWith(`.${rpId}`)) {
      throw new ApiError(400, "rp_mismatch", `origin host ${h} is not ${rpId} or a subdomain of it; passkeys cannot span unrelated domains`);
    }
  }
  return rpId;
}

export async function createProject(input: z.input<typeof newProject>) {
  return act(async () => {
    const dev = await requireDeveloper();
    const b = newProject.parse(input);
    const count = await one<{ n: string }>(`SELECT count(*) AS n FROM projects WHERE developer_id=$1`, [dev.id]);
    if (Number(count?.n ?? 0) >= 25) throw new ApiError(400, "limit", "project limit reached (25)");
    const id = randomId("prj", 10);
    await many(`INSERT INTO projects (id, developer_id, name, environment, rp_id, origins) VALUES ($1,$2,$3,$4,$5,$6)`, [
      id, dev.id, b.name, b.environment, rpIdFor(b.origins), b.origins,
    ]);
    const keys = await insertKeys(id, b.environment);
    await logEvent(id, "project.create", "success", null, { by: dev.id });
    return { projectId: id, publishableKey: keys.publishable!, secretKey: keys.secret! };
  });
}

const settings = z.object({
  name: z.string().trim().min(1).max(64).optional(),
  origins: z.array(origin).min(1).max(20).optional(),
  rpId: z.string().trim().max(253).optional(),
  pqCredentials: z.enum(["prefer", "require"]).optional(),
  authzAlgs: z.array(z.enum(["Ed25519", "ML-DSA-65"])).min(1).optional(),
  authzTtlSeconds: z.number().int().min(30).max(900).optional(),
  deviceEnabled: z.boolean().optional(),
  deviceRetentionDays: z.number().int().min(1).max(365).optional(),
  privateEnabled: z.boolean().optional(),
  solanaCluster: z.enum(["localnet", "devnet", "mainnet-beta"]).nullable().optional(),
  solanaProgramId: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/).nullable().optional(),
});

export async function updateProject(projectId: string, patch: z.input<typeof settings>) {
  return act(async () => {
    const dev = await requireDeveloper();
    const p = await ownedProject(dev.id, projectId);
    const s = settings.parse(patch);
    const origins = s.origins ?? p.origins;
    // Keep the existing RP ID when it still covers the origins: changing it orphans every passkey.
    const keepRp = origins.every((o) => { const h = new URL(o).hostname; return h === p.rp_id || h.endsWith(`.${p.rp_id}`); });
    const rpId = rpIdFor(origins, s.rpId ?? (keepRp ? p.rp_id : undefined));
    const policyChanged = s.authzAlgs !== undefined || s.pqCredentials !== undefined || s.authzTtlSeconds !== undefined;
    await many(
      `UPDATE projects SET name=$2, origins=$3, rp_id=$4, pq_credentials=$5, authz_algs=$6, authz_ttl_seconds=$7,
         device_enabled=$8, device_retention_days=$9, private_enabled=$10, solana_cluster=$11, solana_program_id=$12,
         policy_version = policy_version + $13
       WHERE id=$1`,
      [
        p.id, s.name ?? p.name, origins, rpId, s.pqCredentials ?? p.pq_credentials, s.authzAlgs ?? p.authz_algs,
        s.authzTtlSeconds ?? p.authz_ttl_seconds, s.deviceEnabled ?? p.device_enabled, s.deviceRetentionDays ?? p.device_retention_days,
        s.privateEnabled ?? p.private_enabled,
        s.solanaCluster === undefined ? p.solana_cluster : s.solanaCluster,
        s.solanaProgramId === undefined ? p.solana_program_id : s.solanaProgramId,
        policyChanged ? 1 : 0,
      ],
    );
    if (s.deviceEnabled === false) await many(`DELETE FROM devices WHERE project_id=$1`, [p.id]);
    await logEvent(p.id, "project.update", "success", null, { fields: Object.keys(s) });
    return { updated: true };
  });
}

export async function deleteProject(projectId: string, confirmName: string) {
  return act(async () => {
    const dev = await requireDeveloper();
    const p = await ownedProject(dev.id, projectId);
    if (confirmName !== p.name) throw new ApiError(400, "confirm", "type the project name to confirm");
    await many(`DELETE FROM projects WHERE id=$1 AND developer_id=$2`, [p.id, dev.id]);
    await many(`DELETE FROM events WHERE project_id=$1`, [p.id]);
    return { deleted: true };
  });
}

export async function createKey(projectId: string, kind: "publishable" | "secret") {
  return act(async () => {
    const dev = await requireDeveloper();
    const p = await ownedProject(dev.id, projectId);
    const k = await insertKeys(p.id, p.environment, [z.enum(["publishable", "secret"]).parse(kind)]);
    await logEvent(p.id, "api_key.create", "success", null, { kind });
    return { value: (k.publishable ?? k.secret)! };
  });
}

export async function revokeKey(projectId: string, keyId: string) {
  return act(async () => {
    const dev = await requireDeveloper();
    const p = await ownedProject(dev.id, projectId);
    const rows = await many(`UPDATE api_keys SET revoked_at=now() WHERE id=$1 AND project_id=$2 AND revoked_at IS NULL RETURNING kind`, [keyId, p.id]);
    if (rows.length) await logEvent(p.id, "api_key.revoke", "success", null, { keyId });
    return { revoked: rows.length > 0 };
  });
}

export async function revokeCredential(projectId: string, credentialId: string) {
  return act(async () => {
    const dev = await requireDeveloper();
    const p = await ownedProject(dev.id, projectId);
    const rows = await many<{ user_id: string }>(
      `UPDATE credentials SET revoked_at=now() WHERE project_id=$1 AND id=$2 AND revoked_at IS NULL RETURNING user_id`, [p.id, credentialId]);
    if (rows[0]) {
      await many(`UPDATE sessions SET revoked_at=now() WHERE project_id=$1 AND user_id=$2 AND revoked_at IS NULL`, [p.id, rows[0].user_id]);
      await voidOutstanding(p.id, rows[0].user_id);
      await logEvent(p.id, "credential.revoke", "success", rows[0].user_id, { by: "dashboard" });
    }
    return { revoked: rows.length > 0 };
  });
}

export async function revokePrivate(projectId: string, subject: string) {
  return act(async () => {
    const dev = await requireDeveloper();
    return priv.revoke(await ownedProject(dev.id, projectId), subject);
  });
}

/** Unused sign-in codes, enrollment tokens and approvals must not outlive a revocation. */
async function voidOutstanding(projectId: string, userId: string) {
  await many(`DELETE FROM one_time_tokens WHERE project_id=$1 AND user_id=$2`, [projectId, userId]);
  await many(`UPDATE authorizations SET consumed_at=now() WHERE project_id=$1 AND user_id=$2 AND consumed_at IS NULL`, [projectId, userId]);
}

/** Data export for one end user (privacy request). Contains no secrets. */
export async function exportUser(projectId: string, subject: string) {
  return act(async () => {
    const dev = await requireDeveloper();
    const p = await ownedProject(dev.id, projectId);
    const user = await one(`SELECT id, created_at FROM users WHERE id=$1 AND project_id=$2`, [subject, p.id]);
    if (!user) throw new ApiError(404, "not_found", "no such user");
    return {
      user,
      credentials: await many(`SELECT id, alg, device_type, backed_up, created_at, last_used_at, revoked_at FROM credentials WHERE project_id=$1 AND user_id=$2`, [p.id, subject]),
      sessions: await many(`SELECT created_at, expires_at, revoked_at FROM sessions WHERE project_id=$1 AND user_id=$2`, [p.id, subject]),
      devices: await many(`SELECT first_seen, last_seen FROM devices WHERE project_id=$1 AND user_id=$2`, [p.id, subject]),
      privateCredentials: await many(`SELECT commitment, created_at, revoked_at FROM private_members WHERE project_id=$1 AND user_id=$2`, [p.id, subject]),
      events: await many(`SELECT type, outcome, created_at FROM events WHERE project_id=$1 AND subject=$2 ORDER BY created_at DESC LIMIT 1000`, [p.id, subject]),
    };
  });
}

/** Deletes an end user and everything tied to them. Private group leaves are zeroed (revocation root). */
export async function deleteUser(projectId: string, subject: string) {
  return act(async () => {
    const dev = await requireDeveloper();
    const p = await ownedProject(dev.id, projectId);
    await priv.revoke(p, subject);
    await voidOutstanding(p.id, subject);
    await many(`DELETE FROM sessions WHERE project_id=$1 AND user_id=$2`, [p.id, subject]);
    await many(`DELETE FROM devices WHERE project_id=$1 AND user_id=$2`, [p.id, subject]);
    await many(`DELETE FROM authorizations WHERE project_id=$1 AND user_id=$2`, [p.id, subject]);
    await many(`DELETE FROM users WHERE project_id=$1 AND id=$2`, [p.id, subject]);
    await many(`UPDATE events SET subject=NULL WHERE project_id=$1 AND subject=$2`, [p.id, subject]);
    await logEvent(p.id, "user.delete", "success", null, { by: "dashboard" });
    return { deleted: true };
  });
}
