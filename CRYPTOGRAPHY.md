# Cryptographic inventory

Every algorithm Tactveil uses, where it is used, which implementation provides it, and whether it resists a quantum adversary. No primitive is implemented in this repository.

| Use | Algorithm | Standard | Implementation | Quantum-resistant |
|---|---|---|---|---|
| Authorization token signature 1 | Ed25519 | RFC 8032 | OpenSSL 4.x via `node:crypto` | No |
| Authorization token signature 2 | ML-DSA-65 | FIPS 204 | OpenSSL 4.x via `node:crypto` (server); `@noble/post-quantum` 0.8.0 (browser verification) | Yes |
| Key manifest / trust anchor | SLH-DSA-SHA2-128s | FIPS 205 | OpenSSL 4.x via `node:crypto` | Yes |
| Issuer private keys at rest | AES-256-GCM, key from HKDF-SHA256 | SP 800-38D, RFC 5869 | OpenSSL via `node:crypto` | Yes (256-bit symmetric) |
| Action digest, token hashes, secret-key storage | SHA-256 | FIPS 180-4 | `node:crypto` | Yes (preimage) |
| Device pseudonyms | HMAC-SHA256, per-project key | RFC 2104 | `node:crypto` | Yes |
| Passkeys (most authenticators) | ES256 (P-256), EdDSA, RS256 | WebAuthn L3 | SimpleWebAuthn 14.2.0 | **No** |
| Passkeys (supporting authenticators) | ML-DSA-44/65/87 (COSE -48/-49/-50) | FIPS 204, draft COSE | SimpleWebAuthn 14.2.0 | Yes |
| Private membership proofs | Groth16 on BN254, Poseidon LeanIMT | Semaphore v4 | `@semaphore-protocol/*` 4.14.5, snarkjs 0.7.5 | **No** |
| Playground KEM demo | ML-KEM-768 | FIPS 203 | `@noble/post-quantum` | Yes |
| Transport (deployment) | TLS 1.3, X25519MLKEM768 hybrid group | draft-ietf-tls-ecdhe-mlkem | OpenSSL 3.5+ | Yes (hybrid) |
| On-chain verification | Ed25519 native program | Solana | Solana runtime | **No** |

## Formats

- **TVA1 authorization token**: see [docs/protocol/authorization-token.md](docs/protocol/authorization-token.md).
- **Key manifest**: `GET /api/v1/keys` returns `keys` (kid, alg, SPKI DER base64url, status), `anchor` (SLH-DSA SPKI) and `manifestSignature` = SLH-DSA over `"tactveil/key-manifest/v1\n" ‖ canonicalJson(keys)`.
- **Action digest**: `SHA-256("tactveil/action-digest/v1\n" ‖ canonicalJson({v:1, project, action, payload}))`. Canonical JSON sorts keys, has no whitespace, and allows only safe-integer numbers.
- **WebAuthn challenge for approvals**: `SHA-256("tactveil/webauthn-action/v1\n" ‖ digest ‖ 32 random bytes)`.
- **Private message / scope**: `SHA-256(domain ‖ project ‖ digest ‖ challengeId ‖ exp) mod p` and `SHA-256(domain ‖ project ‖ action ‖ scopeKey) mod p`, where p is the BN254 scalar field.

## Agility, rotation, downgrade

- Token headers name their algorithms. Verifiers take a `requiredAlgs` policy (default: Ed25519 + ML-DSA-65), and a token missing any required algorithm is rejected with `downgrade`. Every signature present must verify.
- Signing keys rotate under a new `kid`. Retired keys still verify; revoked keys do not. The SLH-DSA anchor signs the full list.
- Projects choose `authz_algs` and `pq_credentials` (prefer or require). Changing either bumps `policy_version`, which is embedded in tokens.

## Verification evidence

- `packages/server/src/token.test.ts`: OpenSSL ML-DSA-65 signatures verify in noble and vice versa (two independent implementations); a one-bit change fails; downgrade and partial-signature cases are rejected.
- `apps/web/tests/api.test.ts`: the SLH-DSA manifest verifies and a modified manifest fails.
- `tests/e2e/playground.mjs`: browser-side noble verification of live tokens; ML-KEM round trip and implicit rejection.
- `scripts/pq-tls.mjs`: `openssl s_client` reports `Negotiated TLS1.3 group: X25519MLKEM768`.
- NIST ACVP known-answer vectors are not yet in the suite. That is a gap; cross-implementation agreement is the current evidence.

## Open decision

A December 2026 U.S. government advisory (surfaced by tooling; not reviewed by the team) prefers ML-DSA-87 and ML-KEM-1024. The current defaults follow the product brief (ML-DSA-65, ML-KEM-768 in the X25519MLKEM768 hybrid). Adding ML-DSA-87 means one new `SignatureAlg` value and key type. See docs/decisions/0004.
