import "server-only";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  createPrivateKey,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  sign,
  timingSafeEqual,
} from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { canonicalJson, signToken, type AuthorizationClaims, type PublicKeyEntry, type SignatureAlg } from "@tactveil/server";
import { many, one, withLock, type Db } from "./db";

export const randomId = (prefix: string, bytes = 16) => `${prefix}_${randomBytes(bytes).toString("base64url")}`;
export const sha256 = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// ---------- master key (envelope encryption of issuer private keys) ----------

let masterKey: Buffer | null = null;

function loadMasterKey(): Buffer {
  if (masterKey) return masterKey;
  const env = process.env.TACTVEIL_MASTER_KEY;
  if (env) {
    const k = Buffer.from(env, "base64");
    if (k.length !== 32) throw new Error("TACTVEIL_MASTER_KEY must be 32 bytes, base64 encoded");
    return (masterKey = k);
  }
  if (process.env.NODE_ENV === "production") throw new Error("TACTVEIL_MASTER_KEY is required in production");
  // Development only: persist a generated key next to the embedded database.
  const file = path.join(process.cwd(), ".data", "dev-master-key");
  if (!existsSync(file)) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, randomBytes(32).toString("base64"), { mode: 0o600 });
  }
  return (masterKey = Buffer.from(readFileSync(file, "utf8"), "base64"));
}

function dataKey(purpose: string): Buffer {
  return Buffer.from(hkdfSync("sha256", loadMasterKey(), Buffer.alloc(0), `tactveil/${purpose}/v1`, 32));
}

/** AES-256-GCM. Output: 12-byte nonce || ciphertext || 16-byte tag. aad binds the ciphertext to its row. */
export function seal(plaintext: Buffer, purpose: string, aad: string): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", dataKey(purpose), iv);
  c.setAAD(Buffer.from(aad));
  return Buffer.concat([iv, c.update(plaintext), c.final(), c.getAuthTag()]);
}

export function open(sealed: Buffer, purpose: string, aad: string): Buffer {
  const d = createDecipheriv("aes-256-gcm", dataKey(purpose), sealed.subarray(0, 12));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(sealed.subarray(sealed.length - 16));
  return Buffer.concat([d.update(sealed.subarray(12, sealed.length - 16)), d.final()]);
}

/** Project-scoped HMAC key, used to turn device identifiers into per-project pseudonyms. */
export function projectSalt(projectId: string): Buffer {
  return dataKey(`device-salt/${projectId}`);
}

export function rateBucket(scope: string, ip: string): string {
  return createHmac("sha256", dataKey("rate-limit")).update(JSON.stringify([scope, ip])).digest("hex");
}

// ---------- issuer keys ----------

type KeyAlg = SignatureAlg | "SLH-DSA-SHA2-128s";
const NODE_TYPE: Record<KeyAlg, string> = {
  Ed25519: "ed25519",
  "ML-DSA-65": "ml-dsa-65",
  "SLH-DSA-SHA2-128s": "slh-dsa-sha2-128s",
};

interface KeyRow {
  kid: string;
  alg: KeyAlg;
  spki: Buffer | Uint8Array;
  private_enc: Buffer | Uint8Array;
  status: "active" | "retired" | "revoked";
  created_at: string;
}

async function insertKey(q: Db, kid: string, alg: KeyAlg): Promise<void> {
  const { publicKey, privateKey } = generateKeyPairSync(NODE_TYPE[alg] as "ed25519");
  const spki = publicKey.export({ format: "der", type: "spki" });
  const pkcs8 = privateKey.export({ format: "der", type: "pkcs8" });
  await q.query(`INSERT INTO issuer_keys (kid, alg, spki, private_enc) VALUES ($1,$2,$3,$4)`, [
    kid, alg, spki, seal(pkcs8, "issuer-key", `${kid}|${alg}`),
  ]);
}

async function rotateLocked(q: Db): Promise<string> {
  await q.query(`UPDATE issuer_keys SET status='retired' WHERE status='active' AND alg IN ('Ed25519','ML-DSA-65')`);
  const kid = randomId("k", 8);
  await insertKey(q, kid, "Ed25519");
  await insertKey(q, kid, "ML-DSA-65");
  manifestCache = null;
  return kid;
}

let keysReady = false;

/** Creates the trust anchor (SLH-DSA) and a hybrid signing pair on first use. Serialized across instances. */
export async function ensureIssuerKeys(): Promise<void> {
  if (keysReady) return;
  await withLock("issuer-keys", async (q) => {
    const have = await q.query<{ alg: string }>(`SELECT alg FROM issuer_keys WHERE status='active'`);
    if (!have.some((r) => r.alg === "SLH-DSA-SHA2-128s")) await insertKey(q, randomId("root", 8), "SLH-DSA-SHA2-128s");
    if (!have.some((r) => r.alg === "ML-DSA-65")) await rotateLocked(q);
  });
  keysReady = true;
}

/** Retires the active signing keys and creates a new Ed25519 + ML-DSA-65 pair under a fresh kid. */
export async function rotateSigningKeys(): Promise<string> {
  return withLock("issuer-keys", rotateLocked);
}

const privCache = new Map<string, ReturnType<typeof createPrivateKey>>();
function privateKeyOf(row: KeyRow) {
  const id = `${row.kid}|${row.alg}`;
  let k = privCache.get(id);
  if (!k) {
    k = createPrivateKey({ key: open(Buffer.from(row.private_enc), "issuer-key", id), format: "der", type: "pkcs8" });
    privCache.set(id, k);
  }
  return k;
}

export async function signAuthorization(claims: AuthorizationClaims, algs: SignatureAlg[]): Promise<string> {
  await ensureIssuerKeys();
  const rows = await many<KeyRow>(`SELECT * FROM issuer_keys WHERE status='active' AND alg IN ('Ed25519','ML-DSA-65')`);
  const kid = rows[0]?.kid;
  if (!kid || rows.some((r) => r.kid !== kid)) throw new Error("issuer key set inconsistent");
  return signToken(claims, kid, algs, (alg, msg) => {
    const row = rows.find((r) => r.alg === alg);
    if (!row) throw new Error(`no active ${alg} key`);
    return sign(null, msg, privateKeyOf(row));
  });
}

/** Raw Ed25519 signature by the active issuer key (Solana attestations). Returns the raw 32-byte public key too. */
export async function signWithIssuerEd25519(message: Uint8Array): Promise<{ publicKey: Buffer; signature: Buffer }> {
  await ensureIssuerKeys();
  const row = await one<KeyRow>(`SELECT * FROM issuer_keys WHERE status='active' AND alg='Ed25519'`);
  if (!row) throw new Error("no active Ed25519 issuer key");
  const spki = Buffer.from(row.spki);
  return { publicKey: spki.subarray(spki.length - 32), signature: sign(null, message, privateKeyOf(row)) };
}

export interface PublishedKeys {
  keys: PublicKeyEntry[];
  anchor: { kid: string; alg: "SLH-DSA-SHA2-128s"; spki: string };
  /** SLH-DSA signature over canonicalJson(keys): lets verifiers pin one long-lived hash-based key. */
  manifestSignature: string;
}

let manifestCache: { fingerprint: string; value: PublishedKeys } | null = null;

export async function publishedKeys(): Promise<PublishedKeys> {
  await ensureIssuerKeys();
  const rows = await many<KeyRow>(`SELECT * FROM issuer_keys WHERE status <> 'revoked' ORDER BY created_at DESC`);
  // SLH-DSA signing is slow; re-sign only when the key set (or a status) changes.
  const fingerprint = rows.map((r) => `${r.kid}|${r.alg}|${r.status}`).join(",");
  if (manifestCache?.fingerprint === fingerprint) return manifestCache.value;
  const keys: PublicKeyEntry[] = rows
    .filter((r) => r.alg !== "SLH-DSA-SHA2-128s")
    .map((r) => ({ kid: r.kid, alg: r.alg as SignatureAlg, spki: Buffer.from(r.spki).toString("base64url"), status: r.status }));
  const root = rows.find((r) => r.alg === "SLH-DSA-SHA2-128s" && r.status === "active");
  if (!root) throw new Error("trust anchor missing");
  const manifest = Buffer.from("tactveil/key-manifest/v1\n" + canonicalJson(keys));
  const value: PublishedKeys = {
    keys,
    anchor: { kid: root.kid, alg: "SLH-DSA-SHA2-128s", spki: Buffer.from(root.spki).toString("base64url") },
    manifestSignature: sign(null, manifest, privateKeyOf(root)).toString("base64url"),
  };
  manifestCache = { fingerprint, value };
  return value;
}
