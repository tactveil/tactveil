import "server-only";
import { z } from "zod";
import { actionDigest, verifyToken, type JsonValue, type SignatureAlg } from "@tactveil/server";
import { body, notFound, unauthorized, ApiError } from "./http";
import { projectFromPublishable, projectFromSecret, logEvent } from "./tenancy";
import * as flows from "./flows";
import * as priv from "./private";
import { publishedKeys, signWithIssuerEd25519 } from "./crypto";
import { buildAuthorizationMessage, CLUSTER_TAG } from "@tactveil/solana";
import { createHash } from "node:crypto";
import { COSE_NAMES } from "./passkeys";

const pk = z.string().min(1).max(100);
const obj = z.custom<Record<string, unknown>>((v) => typeof v === "object" && v !== null && !Array.isArray(v), "expected object");
const json: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([z.string().max(4096), z.number().int(), z.boolean(), z.null(), z.array(json).max(64), z.record(z.string().max(64), json)]),
);
/** Payloads are part of what users approve: keep them small. 8 KB canonical JSON at most. */
const payloadJson = json.refine((v) => Buffer.byteLength(JSON.stringify(v)) <= 8192, "payload must be at most 8 KB");
const action = z.string().regex(/^[a-z][a-z0-9_.:-]{0,63}$/);
const device = z.object({ visitorId: z.string().max(64), confidence: z.number().min(0).max(1) }).optional();
const token = z.string().min(10).max(16_384);

type Ctx = { req: Request; cors: Headers };
type Endpoint = { auth: "publishable" | "secret" | "public"; run: (c: Ctx) => Promise<unknown> };

const ENROLL_ACTION = "tactveil.private.enroll";

/** Every API endpoint. Keys are "METHOD path" relative to /api/v1. */
export const endpoints: Record<string, Endpoint> = {
  // ---------- public ----------
  "GET keys": { auth: "public", run: () => publishedKeys() },
  "GET capabilities": {
    auth: "public",
    run: async () => ({
      authorizationSignatures: ["Ed25519", "ML-DSA-65"],
      trustAnchor: "SLH-DSA-SHA2-128s",
      passkeyAlgorithms: Object.entries(COSE_NAMES).map(([id, name]) => ({ cose: Number(id), name, postQuantum: Number(id) <= -48 && Number(id) >= -50 })),
      privateProofSystem: { name: "Semaphore v4", proof: "Groth16", curve: "BN254", postQuantum: false },
      transport: { tlsGroups: ["X25519MLKEM768 (preferred)", "X25519"], note: "terminated by your deployment's TLS layer; see docs/deployment.md" },
    }),
  },

  // ---------- browser (publishable key + allowed origin) ----------
  "POST client/config": {
    auth: "publishable",
    run: async ({ req, cors }) => {
      const b = await body(req, z.object({ publishableKey: pk }));
      const p = await projectFromPublishable(req, b.publishableKey, cors);
      return { projectId: p.id, name: p.name, rpId: p.rp_id, environment: p.environment, deviceEnabled: p.device_enabled, privateEnabled: p.private_enabled, pqCredentials: p.pq_credentials };
    },
  },
  "POST client/registration/options": {
    auth: "publishable",
    run: async ({ req, cors }) => {
      const b = await body(req, z.object({ publishableKey: pk, userName: z.string().min(1).max(64).optional(), enrollmentToken: z.string().max(200).optional() }));
      const p = await projectFromPublishable(req, b.publishableKey, cors);
      return flows.startRegistration(p, b.userName ?? `${p.name} account`, b.enrollmentToken);
    },
  },
  "POST client/registration/verify": {
    auth: "publishable",
    run: async ({ req, cors }) => {
      const b = await body(req, z.object({ publishableKey: pk, challengeId: z.string().max(100), response: obj, enrollmentToken: z.string().max(200).optional(), device }));
      const p = await projectFromPublishable(req, b.publishableKey, cors);
      const code = await flows.finishRegistration(p, b.challengeId, b.response as never, b.enrollmentToken, b.device);
      return { code: code.token, expiresAt: code.expiresAt };
    },
  },
  "POST client/authentication/options": {
    auth: "publishable",
    run: async ({ req, cors }) => {
      const b = await body(req, z.object({ publishableKey: pk }));
      return flows.startAuthentication(await projectFromPublishable(req, b.publishableKey, cors));
    },
  },
  "POST client/authentication/verify": {
    auth: "publishable",
    run: async ({ req, cors }) => {
      const b = await body(req, z.object({ publishableKey: pk, challengeId: z.string().max(100), response: obj, device }));
      const p = await projectFromPublishable(req, b.publishableKey, cors);
      const code = await flows.finishAuthentication(p, b.challengeId, b.response as never, b.device);
      return { code: code.token, expiresAt: code.expiresAt };
    },
  },
  "POST client/authorization/options": {
    auth: "publishable",
    run: async ({ req, cors }) => {
      const b = await body(req, z.object({ publishableKey: pk, action, payload: payloadJson, credentialId: z.string().max(1400).optional() }));
      return flows.startAuthorization(await projectFromPublishable(req, b.publishableKey, cors), b.action, b.payload, b.credentialId);
    },
  },
  "POST client/authorization/verify": {
    auth: "publishable",
    run: async ({ req, cors }) => {
      const b = await body(req, z.object({ publishableKey: pk, challengeId: z.string().max(100), response: obj }));
      const p = await projectFromPublishable(req, b.publishableKey, cors);
      const r = await flows.finishAuthorization(p, b.challengeId, b.response as never);
      return { authorization: r.authorization, expiresAt: r.claims.exp, action: r.claims.act, digest: r.claims.dig, credentialAlg: r.claims.cred_alg };
    },
  },
  "POST client/private/group": {
    auth: "publishable",
    run: async ({ req, cors }) => {
      const b = await body(req, z.object({ publishableKey: pk }));
      const p = await projectFromPublishable(req, b.publishableKey, cors);
      if (!p.private_enabled) throw new ApiError(403, "private_disabled", "private authorization is not enabled for this project");
      return priv.currentGroup(p.id);
    },
  },
  "POST client/private/enroll": {
    auth: "publishable",
    run: async ({ req, cors }) => {
      const b = await body(req, z.object({ publishableKey: pk, commitment: z.string().max(80), authorization: token }));
      const p = await projectFromPublishable(req, b.publishableKey, cors);
      if (!p.private_enabled) throw new ApiError(403, "private_disabled", "private authorization is not enabled for this project");
      priv.assertCommitment(b.commitment);
      // Enrollment is itself a passkey-approved action bound to this exact commitment.
      const digest = actionDigest(p.id, ENROLL_ACTION, { commitment: b.commitment });
      const { keys } = await publishedKeys();
      let claims;
      try {
        claims = verifyToken(b.authorization, { keys, requiredAlgs: p.authz_algs as SignatureAlg[], audience: p.id, action: ENROLL_ACTION, digest });
      } catch (e) {
        throw new ApiError(401, "enrollment_unauthorized", (e as Error).message);
      }
      await flows.consumeAuthorization(p, claims.jti, digest);
      return priv.enroll(p, claims.sub, b.commitment);
    },
  },
  "POST client/private/challenge": {
    auth: "publishable",
    run: async ({ req, cors }) => {
      const b = await body(req, z.object({ publishableKey: pk, action, payload: payloadJson, scope: z.string().max(128).optional() }));
      const p = await projectFromPublishable(req, b.publishableKey, cors);
      if (!p.private_enabled) throw new ApiError(403, "private_disabled", "private authorization is not enabled for this project");
      return priv.createChallenge(p, b.action, b.payload, b.scope);
    },
  },

  // ---------- server (secret key) ----------
  "GET project": {
    auth: "secret",
    run: async ({ req }) => {
      const p = await projectFromSecret(req);
      return { id: p.id, name: p.name, environment: p.environment, authorizationAlgorithms: p.authz_algs, policyVersion: p.policy_version };
    },
  },
  "POST sessions/exchange": {
    auth: "secret",
    run: async ({ req }) => {
      const p = await projectFromSecret(req);
      return flows.exchangeCode(p, (await body(req, z.object({ code: z.string().max(200) }))).code);
    },
  },
  "POST sessions/verify": {
    auth: "secret",
    run: async ({ req }) => {
      const p = await projectFromSecret(req);
      return flows.verifySession(p, (await body(req, z.object({ token: z.string().max(200) }))).token);
    },
  },
  "POST sessions/revoke": {
    auth: "secret",
    run: async ({ req }) => {
      const p = await projectFromSecret(req);
      return flows.revokeSession(p, (await body(req, z.object({ token: z.string().max(200) }))).token);
    },
  },
  "POST enrollment-tokens": {
    auth: "secret",
    run: async ({ req }) => {
      const p = await projectFromSecret(req);
      return flows.createEnrollmentToken(p, (await body(req, z.object({ subject: z.string().max(100) }))).subject);
    },
  },
  "POST authorizations/consume": {
    auth: "secret",
    run: async ({ req }) => {
      const p = await projectFromSecret(req);
      const b = await body(req, z.object({ token, action, payload: payloadJson }));
      const digest = actionDigest(p.id, b.action, b.payload);
      const { keys } = await publishedKeys();
      let claims;
      try {
        claims = verifyToken(b.token, { keys, requiredAlgs: p.authz_algs as SignatureAlg[], audience: p.id, action: b.action, digest });
      } catch (e) {
        await logEvent(p.id, "authorization.consume", "failure", null, { reason: (e as { code?: string }).code ?? "invalid" });
        throw new ApiError(401, "authorization_invalid", (e as Error).message);
      }
      return flows.consumeAuthorization(p, claims.jti, digest);
    },
  },
  "POST solana/attest": {
    auth: "secret",
    run: async ({ req }) => {
      const p = await projectFromSecret(req);
      if (!p.solana_program_id || !p.solana_cluster) throw new ApiError(400, "solana_not_configured", "set a Solana cluster and program ID for this project first");
      const base58 = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
      const b = await body(req, z.object({ token, action, payload: payloadJson, authority: base58, recipient: base58 }));
      const digest = actionDigest(p.id, b.action, b.payload);
      const { keys } = await publishedKeys();
      let claims;
      try {
        claims = verifyToken(b.token, { keys, requiredAlgs: p.authz_algs as SignatureAlg[], audience: p.id, action: b.action, digest });
      } catch (e) {
        throw new ApiError(401, "authorization_invalid", (e as Error).message);
      }
      // Burn it off-chain too, so one approval cannot be spent both on-chain and off-chain.
      await flows.consumeAuthorization(p, claims.jti, digest);
      const nonce = createHash("sha256").update(`tactveil/solana-nonce/v1\n${claims.jti}`).digest();
      const clusterTag = CLUSTER_TAG[p.solana_cluster === "mainnet-beta" ? "mainnet" : (p.solana_cluster as "localnet" | "devnet")];
      const message = buildAuthorizationMessage({
        programId: p.solana_program_id, clusterTag, actionDigest: digest, authority: b.authority, recipient: b.recipient, nonce, expiresAt: claims.exp,
      });
      const { publicKey, signature } = await signWithIssuerEd25519(message);
      await logEvent(p.id, "solana.attest", "success", claims.sub, { cluster: p.solana_cluster });
      return {
        programId: p.solana_program_id, cluster: p.solana_cluster, clusterTag, actionDigest: digest, nonce: nonce.toString("hex"), expiresAt: claims.exp,
        issuerPublicKey: publicKey.toString("hex"), signature: signature.toString("hex"), message: Buffer.from(message).toString("hex"),
      };
    },
  },
  "POST private/verify": {
    auth: "secret",
    run: async ({ req }) => {
      const p = await projectFromSecret(req);
      const b = await body(req, z.object({ challengeId: z.string().max(100), action, payload: payloadJson, proof: obj, expectedScope: z.string().max(128).optional() }));
      return priv.verifyPrivate(p, b);
    },
  },
  "POST private/revoke": {
    auth: "secret",
    run: async ({ req }) => {
      const p = await projectFromSecret(req);
      const b = await body(req, z.object({ subject: z.string().max(100), commitment: z.string().max(80).optional() }));
      return priv.revoke(p, b.subject, b.commitment);
    },
  },
};

export async function dispatch(method: string, path: string, c: Ctx): Promise<unknown> {
  const ep = endpoints[`${method} ${path}`];
  if (!ep) throw notFound(`no endpoint ${method} /api/v1/${path}`);
  if (ep.auth === "secret" && c.req.headers.get("origin")) {
    // Secret keys must never be used from a browser context.
    throw unauthorized("secret-key endpoints cannot be called from a browser");
  }
  return ep.run(c);
}
