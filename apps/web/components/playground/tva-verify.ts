import { ed25519 } from "@noble/curves/ed25519.js";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

/**
 * Independent, in-browser verification of a TVA1 authorization token using @noble
 * (a different implementation from the server's OpenSSL). Public keys come from /api/v1/keys.
 * The raw key is the tail of the DER SubjectPublicKeyInfo (BIT STRING contents).
 */
const RAW_LEN = { Ed25519: 32, "ML-DSA-65": 1952 } as const;
type Alg = keyof typeof RAW_LEN;

const b64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));

export interface IndependentResult {
  alg: Alg;
  valid: boolean;
  publicKeyBytes: number;
  signatureBytes: number;
  ms: number;
}

export async function verifyTokenInBrowser(token: string): Promise<IndependentResult[]> {
  const parts = token.split(".");
  const header = JSON.parse(new TextDecoder().decode(b64u(parts[0]))) as { kid: string; algs: Alg[] };
  const res = await fetch("/api/v1/keys");
  const { data } = (await res.json()) as { data: { keys: { kid: string; alg: Alg; spki: string; status: string }[] } };
  const message = new TextEncoder().encode(`tactveil/authz/v1\n${parts[0]}.${parts[1]}`);
  return header.algs.map((alg, i) => {
    const entry = data.keys.find((k) => k.kid === header.kid && k.alg === alg);
    const sig = b64u(parts[2 + i]);
    if (!entry) return { alg, valid: false, publicKeyBytes: 0, signatureBytes: sig.length, ms: 0 };
    const spki = b64u(entry.spki);
    const pub = spki.slice(spki.length - RAW_LEN[alg]);
    const t0 = performance.now();
    const valid = alg === "Ed25519" ? ed25519.verify(sig, message, pub) : ml_dsa65.verify(sig, message, pub);
    return { alg, valid, publicKeyBytes: pub.length, signatureBytes: sig.length, ms: Math.round((performance.now() - t0) * 100) / 100 };
  });
}

export function decodeClaims(token: string): Record<string, unknown> {
  return JSON.parse(new TextDecoder().decode(b64u(token.split(".")[1])));
}
