# Build status (17 December 2026)

Legend: **Working**, verified by an automated test. **Built, untested**: the code exists but no test runs it. **Not built**: absent. Environment: macOS arm64, Node 26.14, OpenSSL 4.1.1, Chromium 160 headless with a CDP virtual authenticator.

## Acceptance criteria (product brief §19)

| # | Criterion | Status | Evidence |
|---|---|---|---|
| 1 | Developer creates a project | Working | `tests/e2e/acceptance.mjs` step 1 |
| 2 | Configures an authorized domain | Working | step 1 (origins) + step 2 |
| 3 | Receives valid credentials | Working | steps 1, 3-4 |
| 4 | Separate example app integrates the SDK | Working | `examples/vanilla-js` on its own origin, steps 3-4 |
| 5 | User registers a real passkey | Working (virtual authenticator); not yet tested on physical devices | steps 5-7 |
| 6 | User authenticates | Working | steps 5-7 |
| 7 | Backend verifies and creates a session | Working | steps 5-7 |
| 8 | User approves a specific action | Working | step 8 |
| 9 | Modified or replayed authorization rejected | Working | steps 9a, 9b; `api.test.ts` |
| 10 | User enrolls a private credential | Working | step 10 |
| 11 | Genuine ZK proof generated | Working (Semaphore v4 Groth16, in browser) | steps 11-12; `playground.mjs` |
| 12 | Independent verifier validates it | Working (server verify; integrator-side offline check documented, not packaged) | steps 11-12 |
| 13 | Revoked credential or replayed nullifier rejected | Working | steps 13a, 13b; `api.test.ts` stale_root |
| 14 | ML-DSA signature generated and verified | Working | `token.test.ts` (OpenSSL ↔ noble), playground |
| 15 | Tampered PQ signature rejected | Working | `token.test.ts`, playground |
| 16 | ML-KEM encaps/decaps tests | Working (playground round trip + implicit rejection; OpenSSL timings in bench) | `playground.mjs`, `docs/benchmarks` |
| 17 | Hybrid TLS negotiated and measured | Working | `scripts/pq-tls.mjs`: `openssl s_client` reports X25519MLKEM768 |
| 18 | Solana verifier validates on localnet/devnet | Working on **localnet**: Tactveil-attested passkey approval verified on-chain (tx `2ReSJzDx…4DHL`, 20,639 CU), replay rejected. **Devnet blocked**: faucet rate limit | `apps/web/tests/solana.e2e.test.ts`; `anchor test` 8/8; Rust unit 3/3 |
| 19 | Dashboard shows real project activity | Working | step 19 |
| 20 | Docs examples work without undocumented steps | Working for the quickstart and example app (followed by the E2E script) | `acceptance.mjs` |

The browser suites ran against a local production build with CSP enabled, an isolated embedded database and a virtual authenticator.

## Modules

| Module | Status |
|---|---|
| Auth: registration, discoverable sign-in, multiple passkeys, enrollment tokens (add device/recovery), sessions, revocation, ML-DSA passkey preference/requirement | Working |
| Auth: hosted pages with OAuth 2.0 + PKCE / OIDC, custom auth domains | Not built |
| Verify: action digest, digest-derived challenge, hybrid TVA1, offline verify, single use, policy versions | Working |
| Device: consent-gated FingerprintJS (telemetry off), per-project HMAC, retention, risk result | Working (virtual browser only) |
| Private: enrollment, root versions, revocation roots, scoped nullifiers, browser proving | Working |
| Private: in-circuit WebAuthn verification (higher assurance) | Not built (evaluated in ROADMAP) |
| Quantum: ML-DSA-65 + Ed25519 hybrid tokens, SLH-DSA manifest, rotation and revocation (admin API), downgrade rejection, inventory | Working |
| Quantum: NIST ACVP known-answer vectors | Not built |
| Protocol: Anchor program, TS instruction builder, attestation endpoint `/api/v1/solana/attest` | Program deployed on mainnet (`8r79…42SV`); builder and endpoint working; mainnet config account absent on 17 December |
| Dashboard: projects, environments, keys (create/revoke), domains/RP ID, policies, users, credential revoke, export/delete user, private roots, events, Solana config, integration snippets | Working |
| Dashboard: organizations with teams, webhooks, billing, usage graphs | Not built |
| Website: every brief route, SEO metadata, canonical URLs, sitemap, robots, Open Graph image, JSON-LD | Working |
| Playground: passkey, approval (+ browser re-verification), device, ZK, ML-DSA, ML-KEM | Working |
| Playground: Solana | Explorer link shown only when a program ID is configured |

## Verification on 17 December 2026

- Workspace tests passed across the browser SDK (6), server SDK (15), Solana SDK (7) and web app (33). The additional full-chain test passed separately on a disposable local validator.
- Rust unit tests passed (3), as did the Anchor suite (8). The local validator used the existing compiled program and IDL.
- The production build, type checks, lint, 12 acceptance scenarios, six dashboard auth scenarios, playground and axe checks on ten pages passed.
- The three packed SDKs installed into a clean temporary project. All entry points imported, including React.
- The production dependency audit reported no known vulnerabilities. The [internal review](docs/security/review-2026-12-15.md) is separate from an external audit.
- Public checks returned HTTP 200 for the site, capabilities and keys. A TLS 1.3 handshake with tactveil.com negotiated X25519MLKEM768.

## Remaining release work

1. Confirm the production trust anchor and issuer, initialize the deployed Solana verifier and record a mainnet approval and replay rejection. Localnet results do not establish mainnet operation.
2. Publish the three SDKs with provenance and test a clean registry install. Public registry lookups returned 404.
3. Before rolling out shared quotas, verify the proxy topology. Test recovery, monitoring, key custody and scaling under production-like traffic. See [deployment](docs/deployment.md).
4. Complete physical-device passkey testing and independent security review.
