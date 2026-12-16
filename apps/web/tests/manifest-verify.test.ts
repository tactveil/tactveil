import { generateKeyPairSync, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canonicalJson as serverCanonical } from "@tactveil/server";
import { canonicalJson, manifestMessage, verifyManifest, type Manifest } from "../components/verify/manifest";

const KEYS = [
  { kid: "k_b", alg: "ML-DSA-65", spki: "AAA", status: "active" },
  { kid: "k_a", alg: "Ed25519", spki: "BBB", status: "retired" },
];

function signedManifest(): Manifest {
  const { publicKey, privateKey } = generateKeyPairSync("slh-dsa-sha2-128s" as never);
  const spki = publicKey.export({ format: "der", type: "spki" }).toString("base64url");
  const manifestSignature = sign(null, Buffer.from(manifestMessage(KEYS)), privateKey).toString("base64url");
  return { keys: KEYS, anchor: { kid: "root_1", alg: "SLH-DSA-SHA2-128s", spki }, manifestSignature };
}

describe("browser manifest verification", () => {
  it("matches the server's canonical JSON", () => {
    const sample = { z: [1, "two", { b: true, a: null }], a: 'é"x' };
    expect(canonicalJson(sample)).toBe(serverCanonical(sample));
  });

  it("accepts an OpenSSL-signed manifest and rejects any change", () => {
    const m = signedManifest();
    expect(verifyManifest(m).valid).toBe(true);
    const tampered = manifestMessage(m.keys);
    tampered[tampered.length - 2] ^= 1;
    expect(verifyManifest(m, tampered).valid).toBe(false);
    expect(verifyManifest({ ...m, keys: [{ ...KEYS[0], status: "retired" }, KEYS[1]] }).valid).toBe(false);
  });
});
