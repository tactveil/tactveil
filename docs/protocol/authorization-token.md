# TVA1 authorization token

```
token          = b64url(header) "." b64url(claims) 1*("." b64url(signature))
signed message = "tactveil/authz/v1\n" || b64url(header) "." b64url(claims)
header         = { "v": 1, "typ": "tv-authz", "kid": string, "algs": ["Ed25519", "ML-DSA-65"] }
claims         = { iss, aud (project id), sub (subject), act, dig (hex action digest), jti,
                   iat, exp (unix seconds), pv (policy version), uv (bool), cred_alg (COSE id) }
```

Signatures appear in the order of `header.algs`. Their count must equal `algs.length`; there are no duplicates and no unknown algorithms. Ed25519 and ML-DSA-65 are pure signatures (no pre-hash, empty context) over the signed message.

## Verification (reference: `packages/server/src/token.ts`)

1. Parse; reject malformed input, a wrong version or type, or a count mismatch.
2. For each algorithm in the verifier's `requiredAlgs`: if it is absent from `header.algs`, reject with `downgrade`.
3. For each algorithm in `header.algs`: find the key by `kid` and `alg` (not revoked), check the key type, and verify. If any one fails, reject.
4. Check `exp` (30 s skew), `iat`, `aud == project`, `act == expected action`, `dig == actionDigest(project, action, payload you will execute)`.
5. Single use: `POST /api/v1/authorizations/consume` (done by `verifyAuthorization` unless `consume: false`).
