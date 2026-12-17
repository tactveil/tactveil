# Threat model

Assets: issuer signing keys, project secret keys, sessions, credential public keys and counters, authorizations, private group integrity, end-user privacy across projects.

| Threat | Mitigation | Residual risk | Evidence |
|---|---|---|---|
| Phishing / unauthorized origin | WebAuthn origin and RP ID checks; publishable keys accepted only from allowlisted origins | Misconfigured allowlist by the developer | api.test: wrong origin, wrong RP ID |
| Replayed assertion | Challenges are single-use (`DELETE … RETURNING`) and expire in 5 min | none known | api.test: replay, expiry |
| Forged / invalid signature | SimpleWebAuthn verification; UV required | Library bugs | api.test: bad signature, UV=false |
| Credential theft (device) | Passkeys are device- or sync-provider bound; revocation ends sessions | Compromised sync provider | dashboard revoke |
| Session hijacking | 256-bit random tokens stored as SHA-256; expiry and revocation; HttpOnly cookies in the example | XSS on the integrator's site | — |
| Enrollment attack (adding a passkey to a victim) | Enrollment tokens: secret-key only, 15 min, single use, bound to subject | Weak recovery checks on the integrator side | api.test: forged token |
| Account recovery abuse | Recovery goes through the same enrollment tokens; the integrator owns identity proofing | Integrator policy | docs |
| Cross-tenant exposure | `project_id` on every row and query; credentials keyed by (project, id) | Future query mistakes (RLS not yet enabled) | api.test: cross-tenant passkey, code, token |
| Action substitution | Digest over project + action + canonical payload; WebAuthn challenge derived from digest; verifier recomputes the digest | The UI shows different values than it signs | api.test, e2e 9b |
| Authorization replay | `jti` consumed atomically; short expiry | Integrator skips the consume step (`consume:false`) | api.test, e2e 9a |
| Forged ZK proof | Groth16 verification; message, scope and root checks | Trusted setup (Semaphore ceremony) | api.test: tampered proof |
| Stale or unauthorized root | Roots accepted only at or after the latest revocation and within 1 h | A 1 h window for enrollment-only churn | api.test: stale_root |
| Nullifier reuse | Unique (project, scope, nullifier) | none known | api.test, e2e 13a |
| Compromised issuer (Tactveil) | See below; SLH-DSA anchor pinning detects key substitution | Full authority over issued tokens | — |
| Downgrade | `requiredAlgs` must all be present and valid | Integrator lowers the policy | token.test, api.test |
| Quantum adversary | ML-DSA-65 + SLH-DSA on issued artifacts; X25519MLKEM768 TLS | P-256 passkeys, Groth16 and Solana are classical | CRYPTOGRAPHY.md |
| Malicious Solana instructions | Exact ed25519 offsets (same-instruction indices), issuer key, exact 193-byte message, PDAs | Tested end to end on a validator, including 8 adversarial cases | programs/…/README |
| Malicious dependency | Pinned versions, lockfile, `pnpm audit` in CI, overrides for transitive advisories | Supply-chain compromise of a pinned version | CI |
| Denial of service | Body limit 256 KB, rate limit 120/min per IP per route, bounded payload depth | Shared PostgreSQL counters add database traffic. ZK verification consumes CPU | — |
| Cross-application correlation | Per-project subjects; per-project HMAC device hashes; no global IDs | Same passkey provider across sites (outside our control) | — |
| Malicious developer | Projects isolated; demo project separate; secret keys refused from browsers | A developer can see their own users' events | — |
| Compromised browser | Out of scope for any web auth; the passkey still requires UV per approval | Malware can drive approvals the user confirms | — |

## If Tactveil is compromised

With database and master key access, an attacker can mint sessions and authorizations for any project, read subject↔commitment links and alter group roots. They cannot obtain passkey private keys, biometric data or members' private secrets. Mitigations available to integrators: verify the raw WebAuthn assertion (its challenge commits to the digest) and pin the SLH-DSA anchor. Operational mitigations: KMS/HSM for issuer keys, separate the master key from the database, and audit-log export.

## Fail-closed behavior

Missing mandated signatures, unknown keys, malformed tokens, stale roots and any verification exception all reject. Device risk is advisory and never grants access.
