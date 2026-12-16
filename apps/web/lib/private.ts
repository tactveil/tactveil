import "server-only";
import { createHash } from "node:crypto";
import { Group } from "@semaphore-protocol/core";
import { verifyProof, type SemaphoreProof } from "@semaphore-protocol/proof";
import { actionDigest, type JsonValue } from "@tactveil/server";
import { db, many, one, withLock, type Db } from "./db";
import { randomId } from "./crypto";
import { ApiError, bad, conflict } from "./http";
import { logEvent, type Project } from "./tenancy";

/**
 * Tactveil Private: Semaphore v4 (Groth16 over BN254, LeanIMT Poseidon Merkle tree).
 *
 * Proves: "the holder of a secret whose commitment is a non-revoked member of this project's
 * credential group approves exactly this action", without revealing which member.
 * Does NOT prove fresh biometric verification (a proof can be made without touching the passkey)
 * and Groth16/BN254 is NOT quantum-resistant. See docs/security/private-authorization.md.
 */

const SNARK_FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
const CHALLENGE_TTL_S = 5 * 60;
/** Non-revocation roots stay valid for this long so concurrent enrollments do not break in-flight proofs. */
const ROOT_GRACE_MS = 60 * 60_000;

const h = (...parts: string[]) => BigInt("0x" + createHash("sha256").update(parts.join("\n")).digest("hex")) % SNARK_FIELD;

export function assertCommitment(c: string): void {
  if (!/^\d{1,78}$/.test(c) || BigInt(c) === 0n || BigInt(c) >= SNARK_FIELD) throw bad("invalid_commitment", "commitment must be a non-zero BN254 field element (decimal)");
}

interface MemberRow { commitment: string; position: number; revoked_at: string | null; user_id: string }

async function buildGroup(q: Db, projectId: string): Promise<{ group: Group; members: string[] }> {
  const rows = await q.query<MemberRow>(`SELECT commitment, position, revoked_at FROM private_members WHERE project_id=$1 ORDER BY position`, [projectId]);
  // Revoked members stay in place as zero leaves (LeanIMT removal), so positions never shift.
  const members = rows.map((r) => (r.revoked_at ? "0" : r.commitment));
  const group = new Group();
  rows.forEach((r) => {
    group.addMember(BigInt(r.commitment));
    if (r.revoked_at) group.removeMember(r.position);
  });
  return { group, members };
}

/** Must run under the project lock, so a root always reflects every revocation committed before it. */
async function publishRoot(q: Db, projectId: string, revocation: boolean): Promise<{ root: string; version: number }> {
  const { group } = await buildGroup(q, projectId);
  const root = group.size === 0 ? "0" : group.root.toString();
  const [row] = await q.query<{ version: number }>(
    `INSERT INTO private_roots (project_id, version, root, size, revocation)
     SELECT $1, COALESCE(MAX(version), 0) + 1, $2, $3, $4 FROM private_roots WHERE project_id = $1
     RETURNING version`,
    [projectId, root, group.size, revocation],
  );
  return { root, version: row.version };
}

const groupLock = (projectId: string) => `private-group:${projectId}`;

// shortcut: rebuilds the Poseidon tree per request (fine to ~10k members); cache per root version beyond that.
export async function currentGroup(projectId: string) {
  return (await db()).tx(async (q) => {
    const { members } = await buildGroup(q, projectId);
    const [latest] = await q.query<{ root: string; version: number }>(
      `SELECT root, version FROM private_roots WHERE project_id=$1 ORDER BY version DESC LIMIT 1`, [projectId]);
    return { members, root: latest?.root ?? "0", version: latest?.version ?? 0 };
  });
}

export async function enroll(p: Project, userId: string, commitment: string) {
  assertCommitment(commitment);
  const r = await withLock(groupLock(p.id), async (q) => {
    const dup = await q.query(`SELECT 1 FROM private_members WHERE project_id=$1 AND commitment=$2`, [p.id, commitment]);
    if (dup.length) throw conflict("already_enrolled", "this commitment is already enrolled");
    await q.query(
      `INSERT INTO private_members (project_id, commitment, user_id, position)
       SELECT $1, $2, $3, COALESCE(MAX(position) + 1, 0) FROM private_members WHERE project_id = $1`,
      [p.id, commitment, userId],
    );
    return publishRoot(q, p.id, false);
  });
  await logEvent(p.id, "private.enroll", "success", userId, { rootVersion: r.version });
  return r;
}

/** Revokes every private credential of a user (or one commitment). Publishes a revocation root. */
export async function revoke(p: Project, userId: string, commitment?: string) {
  const r = await withLock(groupLock(p.id), async (q) => {
    const rows = await q.query(
      `UPDATE private_members SET revoked_at = now()
       WHERE project_id=$1 AND user_id=$2 AND revoked_at IS NULL AND ($3::text IS NULL OR commitment = $3) RETURNING commitment`,
      [p.id, userId, commitment ?? null],
    );
    if (rows.length === 0) return { revoked: 0 };
    return { revoked: rows.length, ...(await publishRoot(q, p.id, true)) };
  });
  if (r.revoked) await logEvent(p.id, "private.revoke", "success", userId, { count: r.revoked, rootVersion: (r as { version: number }).version });
  return r;
}

export async function createChallenge(p: Project, action: string, payload: JsonValue, scopeKey?: string) {
  let digest: string;
  try {
    digest = actionDigest(p.id, action, payload);
  } catch (e) {
    throw bad("invalid_action", (e as Error).message);
  }
  const id = randomId("pch");
  const exp = Math.floor(Date.now() / 1000) + CHALLENGE_TTL_S;
  // message binds action + payload + this challenge + expiry; scope defines nullifier uniqueness.
  const message = h("tactveil/private-message/v1", p.id, digest, id, String(exp)).toString();
  const scope = scopeFor(p.id, action, scopeKey ?? id);
  await many(
    `INSERT INTO challenges (id, project_id, kind, challenge, action, digest, payload, expires_at) VALUES ($1,$2,'private',$3,$4,$5,$6::text::jsonb,$7)`,
    [id, p.id, JSON.stringify({ message, scope }), action, digest, JSON.stringify(payload), new Date(exp * 1000)],
  );
  return { challengeId: id, message, scope, expiresAt: exp, digest };
}

async function acceptableRoot(projectId: string, root: string): Promise<number | null> {
  const row = await one<{ version: number }>(
    `SELECT r.version FROM private_roots r
     WHERE r.project_id = $1 AND r.root = $2
       AND r.version >= COALESCE((SELECT MAX(version) FROM private_roots WHERE project_id=$1 AND revocation), 0)
       AND (r.version = (SELECT MAX(version) FROM private_roots WHERE project_id=$1) OR r.created_at > $3)
     ORDER BY r.version DESC LIMIT 1`,
    [projectId, root, new Date(Date.now() - ROOT_GRACE_MS)],
  );
  return row?.version ?? null;
}

/**
 * snarkjs accepts several spellings of one field element ("123", "0123", "0x7b"). Only the
 * canonical decimal spelling is accepted, or one nullifier could be stored under many spellings
 * and reused without limit.
 */
function canonicalProof(raw: unknown): SemaphoreProof | null {
  const r = raw as Record<string, unknown> | null;
  // Only the canonical decimal spelling is accepted (no leading zeros, no hex), below the field modulus.
  const field = (v: unknown) => (typeof v === "string" && /^(0|[1-9]\d{0,77})$/.test(v) && BigInt(v) < SNARK_FIELD ? v : null);
  if (!r || !Array.isArray(r.points) || r.points.length !== 8) return null;
  const points = r.points.map(field);
  const out = { merkleTreeRoot: field(r.merkleTreeRoot), nullifier: field(r.nullifier), message: field(r.message), scope: field(r.scope) };
  const depth = Number(r.merkleTreeDepth);
  if (points.some((x) => x === null) || Object.values(out).some((x) => x === null) || !Number.isInteger(depth) || depth < 1 || depth > 32) return null;
  return { merkleTreeDepth: depth, ...(out as Record<keyof typeof out, string>), points: points as SemaphoreProof["points"] };
}

/** The scope a backend expects: a named scope ("proposal-42"), or undefined for single-use per challenge. */
export const scopeFor = (projectId: string, action: string, scopeKey: string) => h("tactveil/private-scope/v1", projectId, action, scopeKey).toString();

export async function verifyPrivate(p: Project, input: { challengeId: string; action: string; payload: JsonValue; proof: unknown; expectedScope?: string }) {
  const fail = async (code: string, message: string, status = 400): Promise<never> => {
    await logEvent(p.id, "private.verify", "failure", null, { reason: code });
    throw new ApiError(status, code, message);
  };
  // Read, verify, then consume: a rejected (e.g. tampered) submission does not burn the challenge.
  const ch = await one<{ challenge: string; action: string; digest: string; expires_at: string }>(
    `SELECT challenge, action, digest, expires_at FROM challenges WHERE id=$1 AND project_id=$2 AND kind='private'`,
    [input.challengeId, p.id],
  );
  if (!ch) return fail("challenge_invalid", "challenge not found or already used");
  if (new Date(ch.expires_at).getTime() < Date.now()) return fail("challenge_expired", "challenge expired");
  const expected = JSON.parse(ch.challenge) as { message: string; scope: string };
  let digest = "";
  try {
    digest = actionDigest(p.id, input.action, input.payload);
  } catch {
    return fail("invalid_action", "invalid action or payload");
  }
  if (input.action !== ch.action || digest !== ch.digest) return fail("wrong_digest", "payload does not match the challenged action");

  const proof = canonicalProof(input.proof);
  if (!proof) return fail("invalid_proof", "proof is malformed or has non-canonical public inputs");
  // The backend, not the browser, decides which scope the nullifier must be unique in.
  const wanted = scopeFor(p.id, input.action, input.expectedScope ?? input.challengeId);
  if (expected.scope !== wanted) return fail("wrong_scope", "challenge was not issued for the scope your backend expects");
  if (proof.message !== expected.message) return fail("wrong_message", "proof is not bound to this challenge");
  if (proof.scope !== expected.scope) return fail("wrong_scope", "proof scope mismatch");
  const rootVersion = await acceptableRoot(p.id, proof.merkleTreeRoot);
  if (rootVersion === null) return fail("stale_root", "proof uses an unknown, superseded or pre-revocation group root");

  let valid = false;
  try {
    valid = await verifyProof(proof);
  } catch {
    valid = false;
  }
  if (!valid) return fail("invalid_proof", "zero-knowledge proof did not verify");

  const burned = await one(
    `INSERT INTO nullifiers (project_id, scope, nullifier) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING nullifier`,
    [p.id, expected.scope, proof.nullifier],
  );
  if (!burned) return fail("nullifier_used", "this credential already authorized within this scope", 409);
  const consumed = await one(`DELETE FROM challenges WHERE id=$1 AND project_id=$2 AND kind='private' RETURNING id`, [input.challengeId, p.id]);
  if (!consumed) return fail("challenge_invalid", "challenge already used", 409);
  await logEvent(p.id, "private.verify", "success", null, { action: input.action, rootVersion });
  return { valid: true as const, nullifier: proof.nullifier, rootVersion, scope: expected.scope };
}
