import "server-only";
import { randomBytes } from "node:crypto";
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { actionDigest, type JsonValue, type SignatureAlg } from "@tactveil/server";
import { many, one } from "./db";
import { randomId, sha256, signAuthorization } from "./crypto";
import { ApiError, bad, unauthorized } from "./http";
import { authenticationOptions, registrationOptions, verifyAssertion, verifyRegistration, type Rp, type StoredCredential } from "./passkeys";
import { logEvent, type Project } from "./tenancy";
import { assessDevice, type DeviceSignal, type DeviceRisk } from "./device";

export const ISSUER = () => process.env.TACTVEIL_ISSUER ?? "http://localhost:3000";
const AUTH_CODE_TTL_MS = 2 * 60_000;
const ENROLL_TTL_MS = 15 * 60_000;
const SESSION_TTL_MS = 7 * 24 * 3600_000;

export const rpOf = (p: Project): Rp => ({ scope: p.id, id: p.rp_id, name: p.name, origins: p.origins, pq: p.pq_credentials });

const lookupCredential = (projectId: string) => (credId: string) =>
  one<StoredCredential>(
    `SELECT id, user_id, public_key, counter, transports, alg FROM credentials
     WHERE project_id = $1 AND id = $2 AND revoked_at IS NULL`,
    [projectId, credId],
  );

async function consumeOneTime(projectId: string, kind: "auth_code" | "enrollment", token: string) {
  const row = await one<{ user_id: string; data: Record<string, unknown>; expires_at: string }>(
    `DELETE FROM one_time_tokens WHERE token_hash = $1 AND project_id = $2 AND kind = $3 RETURNING user_id, data, expires_at`,
    [sha256(token), projectId, kind],
  );
  if (!row || new Date(row.expires_at).getTime() < Date.now()) return null;
  return row;
}

async function issueOneTime(projectId: string, kind: "auth_code" | "enrollment", userId: string, ttlMs: number, data: object = {}) {
  const token = randomId(kind === "auth_code" ? "code" : "enr", 32);
  const expiresAt = new Date(Date.now() + ttlMs);
  await many(
    `INSERT INTO one_time_tokens (token_hash, project_id, kind, user_id, data, expires_at) VALUES ($1,$2,$3,$4,$5::text::jsonb,$6)`,
    [sha256(token), projectId, kind, userId, JSON.stringify(data), expiresAt],
  );
  return { token, expiresAt: expiresAt.toISOString() };
}

// ---------------- registration ----------------

export async function startRegistration(p: Project, label: string, enrollmentToken?: string) {
  if (enrollmentToken) {
    const tok = await one<{ user_id: string }>(
      `SELECT user_id FROM one_time_tokens WHERE token_hash=$1 AND project_id=$2 AND kind='enrollment' AND expires_at > now()`,
      [sha256(enrollmentToken), p.id],
    );
    if (!tok) throw unauthorized("enrollment token invalid or expired");
    const user = await one<{ id: string; webauthn_user_id: string }>(`SELECT id, webauthn_user_id FROM users WHERE id=$1 AND project_id=$2`, [tok.user_id, p.id]);
    if (!user) throw unauthorized("enrollment token invalid or expired");
    const existing = await many<{ id: string; transports: string[] }>(
      `SELECT id, transports FROM credentials WHERE project_id=$1 AND user_id=$2 AND revoked_at IS NULL`, [p.id, user.id]);
    return registrationOptions(rpOf(p), { id: user.id, handle: user.webauthn_user_id, label }, existing, { payload: { enrollment: true } });
  }
  const user = { id: randomId("usr"), handle: randomBytes(32).toString("base64url"), label };
  return registrationOptions(rpOf(p), user, [], { payload: { handle: user.handle } });
}

export async function finishRegistration(
  p: Project,
  challengeId: string,
  response: RegistrationResponseJSON,
  enrollmentToken: string | undefined,
  device: DeviceSignal | undefined,
) {
  const v = await verifyRegistration(rpOf(p), challengeId, response).catch(async (e) => {
    await logEvent(p.id, "passkey.register", "failure", null, { reason: (e as ApiError).code ?? "error" });
    throw e;
  });
  const userId = v.challenge.user_id!;
  const pending = (v.challenge.payload ?? {}) as { handle?: string; enrollment?: boolean };
  if (pending.enrollment) {
    if (!enrollmentToken) throw unauthorized("enrollment token required");
    const tok = await consumeOneTime(p.id, "enrollment", enrollmentToken);
    if (!tok || tok.user_id !== userId) throw unauthorized("enrollment token invalid or expired");
  } else {
    await many(`INSERT INTO users (id, project_id, webauthn_user_id) VALUES ($1,$2,$3)`, [userId, p.id, pending.handle]);
  }
  const c = v.credential;
  const inserted = await many(
    `INSERT INTO credentials (id, project_id, user_id, public_key, counter, transports, alg, device_type, backed_up)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING RETURNING id`,
    [c.id, p.id, userId, Buffer.from(c.publicKey), c.counter, c.transports, c.alg, c.deviceType, c.backedUp],
  );
  if (inserted.length === 0) throw new ApiError(409, "credential_exists", "this passkey is already registered");
  const risk = await assessDevice(p, userId, device);
  await logEvent(p.id, pending.enrollment ? "passkey.enroll" : "passkey.register", "success", userId, { alg: c.alg, deviceType: c.deviceType });
  return issueOneTime(p.id, "auth_code", userId, AUTH_CODE_TTL_MS, { credentialId: c.id, alg: c.alg, uv: v.userVerified, device: risk });
}

// ---------------- authentication ----------------

export const startAuthentication = (p: Project) => authenticationOptions(rpOf(p), "authenticate");

export async function finishAuthentication(p: Project, challengeId: string, response: AuthenticationResponseJSON, device?: DeviceSignal) {
  const v = await verifyAssertion(rpOf(p), "authenticate", challengeId, response, lookupCredential(p.id)).catch(async (e) => {
    await logEvent(p.id, "passkey.authenticate", "failure", null, { reason: (e as ApiError).code ?? "error" });
    throw e;
  });
  await many(`UPDATE credentials SET counter=$1, last_used_at=now() WHERE project_id=$2 AND id=$3`, [v.newCounter, p.id, v.stored.id]);
  const risk = await assessDevice(p, v.stored.user_id, device);
  await logEvent(p.id, "passkey.authenticate", "success", v.stored.user_id, { alg: v.stored.alg, risk: risk?.risk });
  return issueOneTime(p.id, "auth_code", v.stored.user_id, AUTH_CODE_TTL_MS, { credentialId: v.stored.id, alg: v.stored.alg, uv: v.userVerified, device: risk });
}

// ---------------- sessions (server-side, secret key) ----------------

export async function exchangeCode(p: Project, code: string) {
  const row = await consumeOneTime(p.id, "auth_code", code);
  if (!row) {
    await logEvent(p.id, "session.exchange", "failure", null, { reason: "invalid_code" });
    throw unauthorized("authorization code invalid, expired or already used");
  }
  const token = randomId("ses", 32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await many(`INSERT INTO sessions (token_hash, project_id, user_id, expires_at) VALUES ($1,$2,$3,$4)`, [sha256(token), p.id, row.user_id, expiresAt]);
  await logEvent(p.id, "session.create", "success", row.user_id);
  const d = row.data as { credentialId: string; alg: number; uv: boolean; device: DeviceRisk | null };
  return {
    subject: row.user_id,
    session: { token, expiresAt: expiresAt.toISOString() },
    credential: { id: d.credentialId, alg: d.alg, userVerified: d.uv },
    device: d.device ?? null,
  };
}

export async function verifySession(p: Project, token: string) {
  const row = await one<{ user_id: string; expires_at: string }>(
    `SELECT user_id, expires_at FROM sessions WHERE token_hash=$1 AND project_id=$2 AND revoked_at IS NULL AND expires_at > now()`,
    [sha256(token), p.id],
  );
  if (!row) throw unauthorized("session invalid or expired");
  return { subject: row.user_id, expiresAt: new Date(row.expires_at).toISOString() };
}

export async function revokeSession(p: Project, token: string) {
  const rows = await many(`UPDATE sessions SET revoked_at=now() WHERE token_hash=$1 AND project_id=$2 AND revoked_at IS NULL RETURNING user_id`, [sha256(token), p.id]);
  return { revoked: rows.length > 0 };
}

export async function createEnrollmentToken(p: Project, subject: string) {
  const user = await one(`SELECT id FROM users WHERE id=$1 AND project_id=$2`, [subject, p.id]);
  if (!user) throw bad("unknown_subject", "no such user in this project");
  await logEvent(p.id, "enrollment.token", "success", subject);
  return issueOneTime(p.id, "enrollment", subject, ENROLL_TTL_MS);
}

// ---------------- action authorization (Tactveil Verify) ----------------

/** credentialHint: the credential the user signed in with (remembered by the SDK); narrows the passkey prompt. */
export async function startAuthorization(p: Project, action: string, payload: JsonValue, credentialHint?: string) {
  let digest: string;
  try {
    digest = actionDigest(p.id, action, payload);
  } catch (e) {
    throw bad("invalid_action", (e as Error).message);
  }
  const allow = credentialHint
    ? await many<{ id: string; transports: string[] }>(
        `SELECT id, transports FROM credentials WHERE project_id=$1 AND id=$2 AND revoked_at IS NULL`, [p.id, credentialHint])
    : [];
  const r = await authenticationOptions(rpOf(p), "authorize", { action, digest, payload }, allow);
  return { ...r, digest };
}

export async function finishAuthorization(p: Project, challengeId: string, response: AuthenticationResponseJSON) {
  const v = await verifyAssertion(rpOf(p), "authorize", challengeId, response, lookupCredential(p.id)).catch(async (e) => {
    await logEvent(p.id, "authorization.approve", "failure", null, { reason: (e as ApiError).code ?? "error" });
    throw e;
  });
  await many(`UPDATE credentials SET counter=$1, last_used_at=now() WHERE project_id=$2 AND id=$3`, [v.newCounter, p.id, v.stored.id]);
  const iat = Math.floor(Date.now() / 1000);
  const jti = randomId("az");
  const claims = {
    iss: ISSUER(),
    aud: p.id,
    sub: v.stored.user_id,
    act: v.challenge.action!,
    dig: v.challenge.digest!,
    jti,
    iat,
    exp: iat + p.authz_ttl_seconds,
    pv: p.policy_version,
    uv: v.userVerified,
    cred_alg: v.stored.alg,
  };
  await many(
    `INSERT INTO authorizations (jti, project_id, user_id, action, digest, expires_at) VALUES ($1,$2,$3,$4,$5,$6)`,
    [jti, p.id, claims.sub, claims.act, claims.dig, new Date(claims.exp * 1000)],
  );
  const token = await signAuthorization(claims, p.authz_algs as SignatureAlg[]);
  await logEvent(p.id, "authorization.approve", "success", claims.sub, { action: claims.act, alg: v.stored.alg });
  return { authorization: token, claims };
}

/** Single use: the UPDATE only succeeds once per jti, so a replayed authorization fails here. */
export async function consumeAuthorization(p: Project, jti: string, digest: string) {
  const row = await one<{ user_id: string }>(
    `UPDATE authorizations SET consumed_at = now()
     WHERE jti=$1 AND project_id=$2 AND digest=$3 AND consumed_at IS NULL AND expires_at > now()
     RETURNING user_id`,
    [jti, p.id, digest],
  );
  if (!row) {
    await logEvent(p.id, "authorization.consume", "failure", null, { reason: "replayed_or_invalid" });
    throw new ApiError(409, "authorization_used", "authorization already used, expired, or does not match this action");
  }
  await logEvent(p.id, "authorization.consume", "success", row.user_id);
  return { consumed: true, subject: row.user_id };
}
