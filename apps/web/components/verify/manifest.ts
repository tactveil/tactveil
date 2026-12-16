import { slh_dsa_sha2_128s } from "@noble/post-quantum/slh-dsa.js";

/**
 * Independent check of Tactveil's published key manifest, with @noble (not the server's OpenSSL).
 * The signed message is "tactveil/key-manifest/v1\n" + canonical JSON of the key list.
 */
export interface ManifestKey {
  kid: string;
  alg: string;
  spki: string;
  status: string;
}

export interface Manifest {
  keys: ManifestKey[];
  anchor: { kid: string; alg: string; spki: string };
  manifestSignature: string;
}

export interface ManifestCheck {
  valid: boolean;
  signatureBytes: number;
  messageBytes: number;
  ms: number;
}

const SLH_DSA_128S_PUBLIC_KEY_BYTES = 32;

export const fromB64url = (s: string): Uint8Array =>
  Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));

/** Same rules as @tactveil/server canonicalJson (sorted keys, no whitespace); a test pins them together. */
export function canonicalJson(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new TypeError("numbers must be safe integers");
    return String(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
  }
  throw new TypeError(`unsupported value: ${typeof value}`);
}

export function manifestMessage(keys: ManifestKey[]): Uint8Array {
  return new TextEncoder().encode("tactveil/key-manifest/v1\n" + canonicalJson(keys));
}

export function verifyManifest(m: Manifest, message: Uint8Array = manifestMessage(m.keys)): ManifestCheck {
  if (m.anchor.alg !== "SLH-DSA-SHA2-128s") throw new Error(`unexpected anchor algorithm ${m.anchor.alg}`);
  const spki = fromB64url(m.anchor.spki);
  const publicKey = spki.slice(spki.length - SLH_DSA_128S_PUBLIC_KEY_BYTES);
  const signature = fromB64url(m.manifestSignature);
  const t0 = performance.now();
  const valid = slh_dsa_sha2_128s.verify(signature, message, publicKey);
  return { valid, signatureBytes: signature.length, messageBytes: message.length, ms: Math.round((performance.now() - t0) * 10) / 10 };
}
