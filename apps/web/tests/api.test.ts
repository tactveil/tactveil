import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createPublicKey, verify } from "node:crypto";
import { Identity, Group, generateProof } from "@semaphore-protocol/core";
import { canonicalJson } from "@tactveil/server";
import { many } from "@/lib/db";
import { SoftAuthenticator } from "./soft-authenticator";
import { ORIGIN, approve, call, client, server, signUp, tenant, type Tenant } from "./helpers";

// Integration tests through the real route handler, real SQL (embedded Postgres) and real crypto.

let A: Tenant, B: Tenant;
beforeAll(async () => {
  A = await tenant("alpha", { private: true });
  B = await tenant("beta");
});
afterAll(async () => {
  await (globalThis as { curve_bn128?: { terminate: () => Promise<void> } }).curve_bn128?.terminate();
});

describe("passkey authentication", () => {
  it("registers, signs in and exchanges a code for a session", async () => {
    const { a, subject } = await signUp(A);
    const o = await client(A, "authentication/options");
    const v = await client(A, "authentication/verify", { challengeId: o.data.challengeId, response: a.assert(o.data.options, ORIGIN) });
    const s = await server(A, "sessions/exchange", { code: v.data.code });
    expect(s.data.subject).toBe(subject);
    expect((await server(A, "sessions/verify", { token: s.data.session.token })).data.subject).toBe(subject);
  });

  it("exposes the response request ID to an approved browser origin", async () => {
    const r = await client(A, "config", {});
    expect(r.status).toBe(200);
    expect(r.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(r.headers.get("access-control-expose-headers")).toBe("x-request-id");
    expect(r.headers.get("x-request-id")).toBe(r.requestId);
  });

  it("rejects requests from an unauthorized origin", async () => {
    const r = await client(A, "authentication/options", {}, "https://evil.test");
    expect(r.status).toBe(403);
    expect(r.error?.code).toBe("origin_not_allowed");
    expect(r.headers.has("access-control-allow-origin")).toBe(false);
    expect(r.headers.has("access-control-expose-headers")).toBe(false);
  });

  it("rejects a registration whose clientData origin is wrong", async () => {
    const o = await client(A, "registration/options");
    const r = await client(A, "registration/verify", { challengeId: o.data.challengeId, response: new SoftAuthenticator().register(o.data.options, "https://evil.test") });
    expect(r.error?.code).toBe("registration_rejected");
  });

  it("rejects an incorrect relying-party ID", async () => {
    const o = await client(A, "registration/options");
    const r = await client(A, "registration/verify", { challengeId: o.data.challengeId, response: new SoftAuthenticator().register(o.data.options, ORIGIN, { rpId: "evil.test" }) });
    expect(r.error?.code).toBe("registration_rejected");
  });

  it("rejects registration without user verification", async () => {
    const o = await client(A, "registration/options");
    const r = await client(A, "registration/verify", { challengeId: o.data.challengeId, response: new SoftAuthenticator().register(o.data.options, ORIGIN, { uv: false }) });
    expect(r.error?.code).toBe("registration_rejected");
  });

  it("rejects an invalid assertion signature", async () => {
    const { a } = await signUp(A);
    const o = await client(A, "authentication/options");
    const r = await client(A, "authentication/verify", { challengeId: o.data.challengeId, response: a.assert(o.data.options, ORIGIN, { badSignature: true }) });
    expect(r.error?.code).toBe("assertion_rejected");
  });

  it("rejects a replayed assertion", async () => {
    const { a } = await signUp(A);
    const o = await client(A, "authentication/options");
    const response = a.assert(o.data.options, ORIGIN);
    expect((await client(A, "authentication/verify", { challengeId: o.data.challengeId, response })).status).toBe(200);
    const r = await client(A, "authentication/verify", { challengeId: o.data.challengeId, response });
    expect(r.error?.code).toBe("challenge_invalid");
  });

  it("rejects an expired challenge", async () => {
    const { a } = await signUp(A);
    const o = await client(A, "authentication/options");
    await many(`UPDATE challenges SET expires_at = now() - interval '1 second' WHERE id=$1`, [o.data.challengeId]);
    const r = await client(A, "authentication/verify", { challengeId: o.data.challengeId, response: a.assert(o.data.options, ORIGIN) });
    expect(r.error?.code).toBe("challenge_expired");
  });

  it("rejects a revoked credential", async () => {
    const { a } = await signUp(A);
    await many(`UPDATE credentials SET revoked_at = now() WHERE id=$1`, [a.id]);
    const o = await client(A, "authentication/options");
    const r = await client(A, "authentication/verify", { challengeId: o.data.challengeId, response: a.assert(o.data.options, ORIGIN) });
    expect(r.error?.code).toBe("credential_unknown");
  });

  it("does not accept one tenant's passkey or code in another tenant", async () => {
    const { a } = await signUp(A);
    const o = await client(B, "authentication/options");
    const r = await client(B, "authentication/verify", { challengeId: o.data.challengeId, response: a.assert(o.data.options, ORIGIN) });
    expect(r.error?.code).toBe("credential_unknown");
    const o2 = await client(A, "authentication/options");
    const v = await client(A, "authentication/verify", { challengeId: o2.data.challengeId, response: a.assert(o2.data.options, ORIGIN) });
    expect((await server(B, "sessions/exchange", { code: v.data.code })).status).toBe(401);
    expect((await server(A, "sessions/exchange", { code: v.data.code })).status).toBe(200);
    expect((await server(A, "sessions/exchange", { code: v.data.code })).status).toBe(401);
  });

  it("adds a second passkey only with a valid enrollment token", async () => {
    const { subject } = await signUp(A);
    const bad = await client(A, "registration/options", { enrollmentToken: "enr_forged" });
    expect(bad.status).toBe(401);
    const tok = await server(A, "enrollment-tokens", { subject });
    const o = await client(A, "registration/options", { enrollmentToken: tok.data.token });
    const v = await client(A, "registration/verify", { challengeId: o.data.challengeId, response: new SoftAuthenticator().register(o.data.options, ORIGIN), enrollmentToken: tok.data.token });
    expect((await server(A, "sessions/exchange", { code: v.data.code })).data.subject).toBe(subject);
  });
});

describe("API keys", () => {
  it("rejects missing, forged and revoked secret keys, and secret keys from browsers", async () => {
    expect((await call("GET", "project")).status).toBe(401);
    expect((await call("GET", "project", undefined, { authorization: "Bearer sk_test_" + "x".repeat(43) })).status).toBe(401);
    expect((await call("GET", "project", undefined, { authorization: `Bearer ${A.sk}`, origin: ORIGIN })).status).toBe(401);
    const t = await tenant("gamma");
    expect((await server(t, "project", undefined, "GET")).status).toBe(200);
    await many(`UPDATE api_keys SET revoked_at = now() WHERE project_id=$1`, [t.id]);
    expect((await server(t, "project", undefined, "GET")).status).toBe(401);
  });

  it("publishes signing keys under an SLH-DSA-signed manifest", async () => {
    const r = await call("GET", "keys");
    const { keys, anchor, manifestSignature } = r.data;
    expect(keys.map((k: { alg: string }) => k.alg).sort()).toEqual(["Ed25519", "ML-DSA-65"]);
    const pub = createPublicKey({ key: Buffer.from(anchor.spki, "base64url"), format: "der", type: "spki" });
    expect(pub.asymmetricKeyType).toBe("slh-dsa-sha2-128s");
    const msg = Buffer.from("tactveil/key-manifest/v1\n" + canonicalJson(keys));
    expect(verify(null, msg, pub, Buffer.from(manifestSignature, "base64url"))).toBe(true);
    expect(verify(null, Buffer.concat([msg, Buffer.from(" ")]), pub, Buffer.from(manifestSignature, "base64url"))).toBe(false);
  });
});

describe("action authorization", () => {
  const payload = { amountMinor: "250000000", asset: "USDC", destination: "dest1" };

  it("accepts once, then rejects replay, modified payload, wrong action and other tenants", async () => {
    const { a } = await signUp(A);
    const token = await approve(A, a, "withdraw", payload);
    expect((await server(A, "authorizations/consume", { token, action: "withdraw", payload: { ...payload, destination: "attacker" } })).status).toBe(401);
    expect((await server(A, "authorizations/consume", { token, action: "transfer", payload })).status).toBe(401);
    expect((await server(B, "authorizations/consume", { token, action: "withdraw", payload })).status).toBe(401);
    expect((await server(A, "authorizations/consume", { token, action: "withdraw", payload })).status).toBe(200);
    const replay = await server(A, "authorizations/consume", { token, action: "withdraw", payload });
    expect(replay.status).toBe(409);
    expect(replay.error?.code).toBe("authorization_used");
  });

  it("binds the WebAuthn challenge to the action: an assertion for another challenge is rejected", async () => {
    const { a } = await signUp(A);
    const o1 = await client(A, "authorization/options", { action: "withdraw", payload });
    const o2 = await client(A, "authorization/options", { action: "withdraw", payload: { ...payload, amountMinor: "1" } });
    const r = await client(A, "authorization/verify", { challengeId: o1.data.challengeId, response: a.assert(o1.data.options, ORIGIN, { challenge: o2.data.options.challenge }) });
    expect(r.error?.code).toBe("assertion_rejected");
  });

  it("rejects a token stripped of its ML-DSA signature (downgrade)", async () => {
    const { a } = await signUp(A);
    const token = await approve(A, a, "withdraw", payload);
    const [h, c, ed] = token.split(".");
    const header = JSON.parse(Buffer.from(h, "base64url").toString());
    const downgraded = [Buffer.from(JSON.stringify({ ...header, algs: ["Ed25519"] })).toString("base64url"), c, ed].join(".");
    const r = await server(A, "authorizations/consume", { token: downgraded, action: "withdraw", payload });
    expect(r.status).toBe(401);
    expect(r.error?.message).toMatch(/policy requires ML-DSA-65|signature invalid/);
  });

  it("rejects non-integer numbers so digests stay unambiguous", async () => {
    const r = await client(A, "authorization/options", { action: "withdraw", payload: { amount: 2.5 } });
    expect(r.status).toBe(400);
  });
});

describe("private (zero-knowledge) authorization", () => {
  const ENROLL = "tactveil.private.enroll";

  async function enroll(t: Tenant, a: SoftAuthenticator, id: Identity) {
    const commitment = id.commitment.toString();
    const authorization = await approve(t, a, ENROLL, { commitment });
    return client(t, "private/enroll", { commitment, authorization });
  }

  async function prove(t: Tenant, id: Identity, scope?: string, group?: Group) {
    const ch = await client(t, "private/challenge", { action: "vote", payload: { proposal: "42" }, scope });
    const g = group ?? new Group((await client(t, "private/group")).data.members.map(BigInt));
    const proof = await generateProof(id, g, ch.data.message, ch.data.scope);
    return { challengeId: ch.data.challengeId as string, action: "vote", payload: { proposal: "42" }, proof };
  }

  it("enrolls, verifies, and rejects tampering, replay, nullifier reuse, stale roots and misuse", async () => {
    const users = await Promise.all([signUp(A), signUp(A), signUp(A)]);
    const ids = [new Identity(), new Identity(), new Identity()];
    for (let i = 0; i < 3; i++) expect((await enroll(A, users[i].a, ids[i])).status).toBe(200);

    // an enrollment approval bound to a different commitment is refused
    const auth = await approve(A, users[0].a, ENROLL, { commitment: new Identity().commitment.toString() });
    expect((await client(A, "private/enroll", { commitment: new Identity().commitment.toString(), authorization: auth })).error?.code).toBe("enrollment_unauthorized");
    expect((await client(A, "private/enroll", { commitment: "0", authorization: auth })).status).toBe(400);

    const p = await prove(A, ids[0]);
    const tampered = { ...p, proof: { ...p.proof, points: p.proof.points.map((x, i) => (i === 0 ? (BigInt(x) + 1n).toString() : x)) } };
    expect((await server(A, "private/verify", tampered)).error?.code).toBe("invalid_proof");
    expect((await server(A, "private/verify", { ...p, payload: { proposal: "43" } })).error?.code).toBe("wrong_digest");
    const ok = await server(A, "private/verify", p);
    expect(ok.status).toBe(200);
    expect(ok.data.valid).toBe(true);
    expect((await server(A, "private/verify", p)).error?.code).toBe("challenge_invalid");
    expect((await server(B, "private/verify", p)).status).toBe(400);

    // one approval per member within a scope the BACKEND names
    const scoped = async (scope: string) => ({ ...(await prove(A, ids[1], scope)), expectedScope: "poll-1" });
    expect((await server(A, "private/verify", await scoped("poll-1"))).status).toBe(200);
    expect((await server(A, "private/verify", await scoped("poll-1"))).error?.code).toBe("nullifier_used");
    // a browser that picks its own fresh scope does not get a second vote
    expect((await server(A, "private/verify", await scoped("poll-1-fresh"))).error?.code).toBe("wrong_scope");
    // regression: non-canonical spellings of the same field element are rejected outright
    const aliased = await scoped("poll-1");
    aliased.proof = { ...aliased.proof, nullifier: "00" + aliased.proof.nullifier };
    expect((await server(A, "private/verify", aliased)).error?.code).toBe("invalid_proof");
    const hex = await scoped("poll-1");
    hex.proof = { ...hex.proof, nullifier: "0x" + BigInt(hex.proof.nullifier).toString(16) };
    expect((await server(A, "private/verify", hex)).error?.code).toBe("invalid_proof");

    // revocation: a proof against the pre-revocation group is rejected
    const before = new Group((await client(A, "private/group")).data.members.map(BigInt));
    expect((await server(A, "private/revoke", { subject: users[2].subject })).data.revoked).toBe(1);
    expect((await server(A, "private/verify", await prove(A, ids[2], undefined, before))).error?.code).toBe("stale_root");
    // remaining members still prove against the new root
    expect((await server(A, "private/verify", await prove(A, ids[0]))).status).toBe(200);
  });
});

describe("solana attestation", () => {
  it("consumes the authorization and signs the exact 193-byte program message", async () => {
    const t = await tenant("solana");
    await many(`UPDATE projects SET solana_cluster='devnet', solana_program_id='XMi8P67QJxF2PQBs7Xy9y9cgr3AbjmAUhALTmHrb6ra' WHERE id=$1`, [t.id]);
    const { a } = await signUp(t);
    const payload = { amountMinor: "5", recipient: "11111111111111111111111111111112" };
    const token = await approve(t, a, "approve_transaction", payload);
    const body = { token, action: "approve_transaction", payload, authority: "11111111111111111111111111111112", recipient: "11111111111111111111111111111112" };
    const r = await server(t, "solana/attest", body);
    expect(r.status).toBe(200);
    const msg = Buffer.from(r.data.message, "hex");
    expect(msg.length).toBe(193);
    expect(msg.subarray(57, 89).toString("hex")).toBe(r.data.actionDigest);
    const spkiPrefix = Buffer.from("302a300506032b6570032100", "hex");
    const pub = createPublicKey({ key: Buffer.concat([spkiPrefix, Buffer.from(r.data.issuerPublicKey, "hex")]), format: "der", type: "spki" });
    expect(verify(null, msg, pub, Buffer.from(r.data.signature, "hex"))).toBe(true);
    expect((await server(t, "solana/attest", body)).status).toBe(409);
  });
});

describe("issuer key lifecycle", () => {
  it("keeps tokens valid across rotation and rejects them after the old key is revoked", async () => {
    const { POST: admin } = await import("@/app/api/admin/[action]/route");
    const adminCall = (action: string, body: object = {}, token = "a".repeat(40)) =>
      admin(new Request(`http://localhost/api/admin/${action}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) }) as never, { params: Promise.resolve({ action }) });
    process.env.TACTVEIL_ADMIN_TOKEN = "a".repeat(40);
    try {
      expect((await adminCall("rotate-keys", {}, "wrong-token-wrong-token-wrong-token-xx")).status).toBe(403);
      const t = await tenant("rotation");
      const { a } = await signUp(t);
      const payload = { n: "1" };
      const oldToken = await approve(t, a, "withdraw", payload);
      const oldKid = JSON.parse(Buffer.from(oldToken.split(".")[0], "base64url").toString()).kid;
      expect((await adminCall("rotate-keys")).status).toBe(200);
      const t2 = await approve(t, a, "withdraw", { n: "2" });
      expect(JSON.parse(Buffer.from(t2.split(".")[0], "base64url").toString()).kid).not.toBe(oldKid);
      const keep = await approve(t, a, "withdraw", { n: "3" }); // new key
      expect((await adminCall("revoke-key", { kid: oldKid })).status).toBe(200);
      expect((await server(t, "authorizations/consume", { token: oldToken, action: "withdraw", payload })).status).toBe(401);
      expect((await server(t, "authorizations/consume", { token: keep, action: "withdraw", payload: { n: "3" } })).status).toBe(200);
    } finally {
      delete process.env.TACTVEIL_ADMIN_TOKEN;
    }
  });
});

it("enforces the approval payload cap in UTF-8 bytes", async () => {
  const res = await client(A, "authorization/options", { action: "transfer", payload: { memo: "界".repeat(3000) } });
  expect(res.status).toBe(400);
  expect(res.error?.code).toBe("invalid_request");
});
