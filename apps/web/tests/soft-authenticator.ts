import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from "node:crypto";
import { isoCBOR } from "@simplewebauthn/server/helpers";

/**
 * Minimal software FIDO2 authenticator (ES256, "none" attestation) for negative tests.
 * Lets tests forge exactly one wrong field at a time: origin, RP ID, challenge, signature, flags.
 */
const b64u = (b: Uint8Array | string) => Buffer.from(b).toString("base64url");
const sha = (b: Uint8Array | string) => createHash("sha256").update(b).digest();

export class SoftAuthenticator {
  readonly credentialId = randomBytes(16);
  private readonly key: KeyObject;
  private readonly jwk: { x: string; y: string };
  private counter = 0;
  userHandle = "";

  constructor() {
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    this.key = privateKey;
    this.jwk = publicKey.export({ format: "jwk" }) as { x: string; y: string };
  }

  get id(): string {
    return b64u(this.credentialId);
  }

  register(options: { challenge: string; rp: { id?: string }; user: { id: string } }, origin: string, over: { rpId?: string; type?: string; uv?: boolean } = {}) {
    this.userHandle = options.user.id;
    const cose = new Map<number, number | Uint8Array>([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(this.jwk.x, "base64url")], [-3, Buffer.from(this.jwk.y, "base64url")]]);
    const flags = 0x01 | (over.uv === false ? 0 : 0x04) | 0x40;
    const len = Buffer.alloc(2);
    len.writeUInt16BE(this.credentialId.length);
    const authData = Buffer.concat([sha(over.rpId ?? options.rp.id!), Buffer.from([flags]), Buffer.alloc(4), Buffer.alloc(16), len, this.credentialId, Buffer.from(isoCBOR.encode(cose))]);
    const attestationObject = isoCBOR.encode(new Map<string, unknown>([["fmt", "none"], ["attStmt", new Map()], ["authData", authData]]) as never);
    const clientDataJSON = JSON.stringify({ type: over.type ?? "webauthn.create", challenge: options.challenge, origin, crossOrigin: false });
    return {
      id: this.id, rawId: this.id, type: "public-key",
      response: { clientDataJSON: b64u(clientDataJSON), attestationObject: b64u(attestationObject), transports: ["internal"] },
      clientExtensionResults: {}, authenticatorAttachment: "platform",
    };
  }

  assert(options: { challenge: string; rpId?: string }, origin: string, over: { rpId?: string; challenge?: string; badSignature?: boolean; uv?: boolean; counter?: number } = {}) {
    this.counter = over.counter ?? this.counter + 1;
    const c = Buffer.alloc(4);
    c.writeUInt32BE(this.counter);
    const flags = 0x01 | (over.uv === false ? 0 : 0x04);
    const authenticatorData = Buffer.concat([sha(over.rpId ?? options.rpId!), Buffer.from([flags]), c]);
    const clientDataJSON = JSON.stringify({ type: "webauthn.get", challenge: over.challenge ?? options.challenge, origin, crossOrigin: false });
    const signature = sign("sha256", Buffer.concat([authenticatorData, sha(clientDataJSON)]), this.key);
    if (over.badSignature) signature[signature.length - 3] ^= 0x01;
    return {
      id: this.id, rawId: this.id, type: "public-key",
      response: { clientDataJSON: b64u(clientDataJSON), authenticatorData: b64u(authenticatorData), signature: b64u(signature), userHandle: this.userHandle },
      clientExtensionResults: {}, authenticatorAttachment: "platform",
    };
  }
}
