import "server-only";
import { createHash, randomBytes } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  getDefaultSupportedAlgorithmIDs,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { cose, decodeCredentialPublicKey } from "@simplewebauthn/server/helpers";
import { many, one } from "./db";
import { randomId } from "./crypto";
import { ApiError, bad } from "./http";

/** A relying party: a customer project, or the Tactveil dashboard itself. */
export interface Rp {
  /** project id, or "" for the dashboard */
  scope: string;
  id: string;
  name: string;
  origins: string[];
  pq: "prefer" | "require";
}

const CHALLENGE_TTL_MS = 5 * 60_000;
export const PQ_ALGS = [cose.COSEALG.ML_DSA_44, cose.COSEALG.ML_DSA_65, cose.COSEALG.ML_DSA_87];
export const COSE_NAMES: Record<number, string> = {
  [-7]: "ES256 (P-256)",
  [-8]: "EdDSA (Ed25519)",
  [-35]: "ES384 (P-384)",
  [-257]: "RS256",
  [-48]: "ML-DSA-44",
  [-49]: "ML-DSA-65",
  [-50]: "ML-DSA-87",
};
export const isPqAlg = (alg: number) => PQ_ALGS.includes(alg);

const algsFor = (rp: Rp) => (rp.pq === "require" ? PQ_ALGS : getDefaultSupportedAlgorithmIDs());

interface ChallengeRow {
  id: string;
  project_id: string;
  kind: string;
  challenge: string;
  user_id: string | null;
  action: string | null;
  digest: string | null;
  payload: unknown;
  expires_at: string | Date;
}

export async function storeChallenge(
  rp: Rp,
  kind: string,
  challenge: string,
  extra: { userId?: string; action?: string; digest?: string; payload?: unknown } = {},
): Promise<string> {
  const id = randomId("ch");
  // Opportunistic sweep so abandoned ceremonies cannot grow the table without bound.
  if (Math.random() < 0.02) void many(`DELETE FROM challenges WHERE expires_at < now()`).catch(() => {});
  await many(
    `INSERT INTO challenges (id, project_id, kind, challenge, user_id, action, digest, payload, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::text::jsonb,$9)`,
    [id, rp.scope, kind, challenge, extra.userId ?? null, extra.action ?? null, extra.digest ?? null,
     extra.payload === undefined ? null : JSON.stringify(extra.payload), new Date(Date.now() + CHALLENGE_TTL_MS)],
  );
  return id;
}

/** Atomic single use: the row is deleted by the same statement that reads it. */
export async function consumeChallenge(rp: Rp, kind: string, id: string): Promise<ChallengeRow> {
  const row = await one<ChallengeRow>(
    `DELETE FROM challenges WHERE id = $1 AND project_id = $2 AND kind = $3 RETURNING *`,
    [id, rp.scope, kind],
  );
  if (!row) throw bad("challenge_invalid", "challenge not found or already used");
  if (new Date(row.expires_at).getTime() < Date.now()) throw bad("challenge_expired", "challenge expired; start again");
  return row;
}

export async function registrationOptions(
  rp: Rp,
  user: { id: string; handle: string; label: string },
  exclude: { id: string; transports: string[] }[],
  extra: { userId?: string; payload?: unknown } = {},
) {
  const options = await generateRegistrationOptions({
    rpName: rp.name,
    rpID: rp.id,
    userName: user.label,
    userID: Buffer.from(user.handle, "base64url"),
    attestationType: "none",
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
    supportedAlgorithmIDs: algsFor(rp),
    excludeCredentials: exclude.map((c) => ({ id: c.id, transports: c.transports as never })),
  });
  const challengeId = await storeChallenge(rp, "register", options.challenge, { userId: user.id, payload: extra.payload });
  return { challengeId, options };
}

export interface VerifiedRegistration {
  challenge: ChallengeRow;
  credential: { id: string; publicKey: Uint8Array; counter: number; transports: string[]; alg: number; deviceType: string; backedUp: boolean };
  userVerified: boolean;
}

export async function verifyRegistration(rp: Rp, challengeId: string, response: RegistrationResponseJSON): Promise<VerifiedRegistration> {
  const challenge = await consumeChallenge(rp, "register", challengeId);
  let v;
  try {
    v = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: rp.origins,
      expectedRPID: rp.id,
      requireUserVerification: true,
      supportedAlgorithmIDs: algsFor(rp),
    });
  } catch (e) {
    throw new ApiError(400, "registration_rejected", (e as Error).message);
  }
  if (!v.verified) throw new ApiError(400, "registration_rejected", "attestation could not be verified");
  const { credential, credentialDeviceType, credentialBackedUp, userVerified } = v.registrationInfo;
  const alg = Number(decodeCredentialPublicKey(credential.publicKey).get(cose.COSEKEYS.alg));
  if (rp.pq === "require" && !isPqAlg(alg)) {
    throw new ApiError(400, "pq_required", "this project requires a post-quantum (ML-DSA) passkey");
  }
  return {
    challenge,
    credential: {
      id: credential.id,
      publicKey: credential.publicKey,
      counter: credential.counter,
      transports: credential.transports ?? [],
      alg,
      deviceType: credentialDeviceType,
      backedUp: credentialBackedUp,
    },
    userVerified,
  };
}

/**
 * Authentication options. For action approval, the WebAuthn challenge is
 * SHA-256(domain || digest || nonce): the assertion itself commits to the action, so an
 * independent verifier holding the raw assertion can check the binding too.
 */
export async function authenticationOptions(
  rp: Rp,
  kind: "authenticate" | "authorize",
  extra: { action?: string; digest?: string; payload?: unknown } = {},
  allow: { id: string; transports: string[] }[] = [],
) {
  const challenge = extra.digest
    ? createHash("sha256").update("tactveil/webauthn-action/v1\n").update(Buffer.from(extra.digest, "hex")).update(randomBytes(32)).digest()
    : randomBytes(32);
  const options = await generateAuthenticationOptions({
    rpID: rp.id,
    userVerification: "required",
    challenge,
    allowCredentials: allow.map((c) => ({ id: c.id, transports: c.transports as never })),
  });
  const challengeId = await storeChallenge(rp, kind, options.challenge, extra);
  return { challengeId, options };
}

export interface StoredCredential {
  id: string;
  user_id: string;
  public_key: Uint8Array;
  counter: string | number;
  transports: string[];
  alg: number;
}

export async function verifyAssertion(
  rp: Rp,
  kind: "authenticate" | "authorize",
  challengeId: string,
  response: AuthenticationResponseJSON,
  lookup: (credentialId: string) => Promise<StoredCredential | null>,
) {
  const challenge = await consumeChallenge(rp, kind, challengeId);
  const stored = await lookup(response?.id ?? "");
  if (!stored) throw new ApiError(400, "credential_unknown", "this passkey is not registered or has been revoked");
  let v;
  try {
    v = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: rp.origins,
      expectedRPID: rp.id,
      requireUserVerification: true,
      credential: {
        id: stored.id,
        publicKey: new Uint8Array(stored.public_key),
        counter: Number(stored.counter),
        transports: stored.transports as never,
      },
    });
  } catch (e) {
    throw new ApiError(400, "assertion_rejected", (e as Error).message);
  }
  if (!v.verified) throw new ApiError(400, "assertion_rejected", "signature could not be verified");
  return { challenge, stored, newCounter: v.authenticationInfo.newCounter, userVerified: v.authenticationInfo.userVerified };
}
