# Tactveil project and SDK release report

**Release assessment — controlled integration testing.** A developer can build the three SDKs from source, install the compiled packages and test an approval through a local Solana validator. All three SDKs are [published on npm](https://www.npmjs.com/~tactveil) at 0.2.0. [Issuer initialization](https://explorer.solana.com/tx/3ore2jwBSJ5xNdQyautqKsFQuhk5cYYnDyPPNbmVZbUctEChdFqG9NHQD31EKjkB2QenGeKiusFref3yoHZnC4K8) finalized at Solana mainnet slot 485367933. The [passkey approval](https://explorer.solana.com/tx/tgd3KXVy9Dw5TVxEYyUruTfD1nqKoJFEE4UM5b9sEufiBXL2Lroq9nhhaaLg4AbtptX6EZQkxzJtbDHUVo5hvSp) finalized at slot 485371551. A mainnet simulation at slot 485371674 rejected the same approval before expiry because the [nullifier](https://explorer.solana.com/address/4zxLs3tRjANUHmkDFxPezcEYmwQWpZm5fmiZANAFhNCL) already existed. A GitHub push does not deploy the web service.

This report covers the [previous fixes](https://github.com/tactveil/tactveil/compare/c9de646...b38cf40) and the [SDK changes through edf9be6](https://github.com/tactveil/tactveil/compare/b38cf40...edf9be6). Public infrastructure observations below were made on 17 December 2026. The SDK checks below cover the subsequent 0.2.0 packaging update.

## Maintenance update · 23 December 2026

Updated PGlite to 0.6.4, Noble Curves to 2.5.2, Noble Post-Quantum to 0.8.1 and Sugar High to 2.8.1. The frozen install and production dependency audit passed.

Both HTTP SDKs keep the request ID when a timeout or network interruption occurs after headers arrive. The API exposes the ID to browser clients only after checking the project origin. Regression tests confirm that rejected origins receive no CORS permission and interrupted requests are sent only once. Type checks, lint and the clean package install passed. The validator-only test was skipped.

## Maintenance update · 22 December 2026

The browser and server SDKs distinguish timeouts, network failures and malformed success responses. When JSON is unavailable, they retain the HTTP status and use the request ID header if accessible. A timeout leaves the outcome of a one-time operation uncertain, so neither client resends it automatically.

Six regression cases cover malformed success responses, non-JSON service errors and timeouts while reading the response body. Workspace type checks and the isolated package consumer test passed. The production dependency audit reported no known vulnerabilities. The validator-only case was skipped in this run.

## Maintenance update · 20 December 2026

- Updated Noble Curves and Hashes to 2.5.1, Lenis to 1.3.32 and Playwright to 1.66.1. The frozen install and production audit passed.
- Browser project settings and server issuer keys now return independent copies. Concurrent server requests share metadata fetches and retry after failures. The server retains the project credentials and verification policy supplied at construction.
- CI now runs [the package consumer check](scripts/test-packages.sh). It builds the three tarballs, installs them outside the workspace, checks the server and Solana types together and loads all four entry points.

## Package update · 0.2.0

The browser, server and Solana SDKs are versioned at 0.2.0 in source. Each `pnpm pack` cleans its generated output and rebuilds JavaScript and declarations, preventing obsolete chunks from entering the archive. All three tarballs passed a clean consumer install, strict TypeScript checks and runtime imports, including React. The public registry downloads match the tested archives.

The [dependency patch](https://github.com/tactveil/tactveil/commit/5f9c213) updates Next.js and eslint-config-next to 16.5.3, Tailwind CSS and its Turbopack integration to 4.3.5, SimpleWebAuthn server to 14.2.1, Lenis to 1.3.31 and React declarations to 19.3.4. The frozen install, production build, type checks, lint and 66 workspace tests passed. The validator-only test was skipped during this patch run. Its result below is from the preceding SDK integration run.

The production dependency audit reported no known vulnerabilities. Peer warnings remain for ws, utf-8-validate and ESLint plugins. Review these alongside separate compatibility testing for major updates to Solana Web3, Motion and TypeScript.

## What the platform does

A developer creates a project, registers trusted origins and receives separate browser and backend keys. A user registers a passkey and signs in. The application backend exchanges a short-lived code for a session. For a sensitive action, the user approves a digest of the project, action and payload. The backend checks the signed approval against the intended transaction and signed-in user before spending it once.

| Component | Implemented behavior | Boundary |
|---|---|---|
| Authentication | Discoverable passkeys, multiple credentials, enrollment tokens, session exchange and revocation | Recovery decisions belong to the integrating application. Browser tests use a virtual authenticator. |
| Action verification | TVA1 tokens, policy versions, action digest validation and atomic consumption | Offline signature verification alone cannot enforce single use. |
| Device recognition | Consent-gated FingerprintJS, project-specific HMAC and retention controls | Device recognition supplies a risk signal. It cannot establish identity. |
| Private authorization | Semaphore v4 group membership, Groth16 proofs, revocation roots and scoped nullifiers | Membership does not prove a fresh passkey ceremony. |
| Signing and key distribution | Ed25519 plus ML-DSA-65 approvals, SLH-DSA key manifests, issuer rotation and revocation | P-256, Ed25519, Groth16 and Solana signatures provide classical guarantees. ML-KEM is demonstrated separately. |
| Solana | Ed25519 precompile, Anchor verifier, authority and recipient binding, nullifier accounts | Mainnet approval finalized. Replay rejected in simulation. |
| Developer experience | Dashboard, playground, public verification, API docs, OpenAPI, vanilla JavaScript example | The dashboard supports individual developers. Team roles and billing remain planned. |

## Architecture and recent fixes

The pnpm workspace contains the Next.js 16 service, three TypeScript SDKs and a Rust Anchor program. The service defines 21 v1 endpoints in [one table](apps/web/lib/api.ts) plus a separate [readiness endpoint](https://tactveil.com/api/v1/health). PostgreSQL stores tenant records, issuer metadata, authorization state and shared request limits. Development uses embedded PGlite. The browser receives a publishable key. Secret keys stay on the application backend.

| Earlier issue | Resolution in the repository |
|---|---|
| SDK defaults targeted an unreachable subdomain | Both HTTP clients now default to `https://tactveil.com`. Custom origins remain supported. |
| Build command expanded the workspace glob and skipped a usable Solana distribution | The root script quotes the filter. All three packages build JavaScript and declarations. |
| Dashboard sign-in could invalidate a playground passkey | A dashboard lookup miss preserves the credential. The regression test signs back into the playground. |
| Request limits varied by replica | PostgreSQL coordinates API and dashboard authentication quotas. Forwarded addresses require configured trusted proxy hops. |
| Multibyte payloads exceeded the documented limit | The API checks the 8 KiB limit in UTF-8 bytes. |
| Local chain tests depended on an operator wallet | The test runner creates a disposable wallet and ledger and uses a loopback validator. |
| Release claims and test coverage drifted | Documentation separates mainnet deployment from local validation. CI covers lint, package builds, passkeys, acceptance, playground, accessibility, Rust and secret scanning. |

## SDK changes included in 0.2.0

| Package and standalone commit | Fix and effect |
|---|---|
| [Browser SDK · 38f2090](https://github.com/tactveil/tactveil-sdk/commit/38f20900c6ba8cbfac0a181017018e9058b8d163) | A blocked credential-hint write no longer discards a successful sign-in code. The client can keep a hint in memory. Private enrollment checks storage availability before prompting. Missing response data produces a typed error. Source now uses erasable TypeScript. |
| [Server SDK · 4d41b10](https://github.com/tactveil/tactveil-server/commit/4d41b10201d214700a10bf7c680475630b81d4aa) | `attestSolana` verifies the approval and expected subject before the API spends it. The SDK exposes the wire response and private proof types, includes device confidence and rejects empty success envelopes. |
| [Solana SDK · e1b3394](https://github.com/tactveil/tactveil-solana/commit/e1b3394b9a91402e307f4d60103553d0719db216) | `buildAttestationInstructions` accepts the API hex response, checks the expected program, cluster and reconstructed message, and decodes the issuer key and signature. The existing raw-byte builder remains available. |

**Using the new flow.** Choose the spending path once. For an off-chain action, call `verifyAuthorization` with the session subject. For an on-chain action, call `attestSolana` instead. Derive the recipient and authority from the intended operation and include the destination in the approved payload. Pass the response and expected accounts to `buildAttestationInstructions`. Keep the two instructions adjacent. The on-chain verifier checks the issuer signature. See the [full integration test](apps/web/tests/solana.e2e.test.ts).

**Installation.** Run `pnpm install --frozen-lockfile` and `pnpm -r --filter './packages/**' build` from the repository root. Run `pnpm pack` inside each package directory. Install the generated tarballs into the consumer application. The browser package includes the optional React entry point. For registry installation, see the [SDK guide](https://tactveil.com/developers).

## Verification and evidence

| Check | Outcome | Scope |
|---|---|---|
| Workspace tests | 79 passed | Browser 13, server 24, Solana 8, web 34. The validator-only result below is from the earlier integration run. |
| Full-chain test | 1 passed | Passkey approval, wrong subject rejected before consumption, API attestation, both SDKs, validator acceptance and replay rejection |
| Anchor tests | 8 passed | Disposable local validator using the existing compiled program and IDL |
| Consumer install | Passed | Three tarballs, four runtime entry points, strict TypeScript 5.9.3 with NodeNext and React 19 |
| Type checks and lint | Passed | Workspace TypeScript and web ESLint |
| Previous [CI baseline](https://github.com/tactveil/tactveil/actions/runs/50105923901) | Passed | Production build, 12 acceptance checks, six dashboard scenarios, playground, ten accessibility pages, Rust tests, dependency audit and secret scanning |
| Public service checks on 17 December | Passed | Homepage, capabilities and signing keys returned HTTP 200. A TLS 1.3 handshake negotiated X25519MLKEM768. |
| Mainnet initialization | Passed | [Issuer initialization](https://explorer.solana.com/tx/3ore2jwBSJ5xNdQyautqKsFQuhk5cYYnDyPPNbmVZbUctEChdFqG9NHQD31EKjkB2QenGeKiusFref3yoHZnC4K8) finalized at Solana mainnet slot 485367933. The [passkey approval](https://explorer.solana.com/tx/tgd3KXVy9Dw5TVxEYyUruTfD1nqKoJFEE4UM5b9sEufiBXL2Lroq9nhhaaLg4AbtptX6EZQkxzJtbDHUVo5hvSp) finalized at slot 485371551. A mainnet simulation at slot 485371674 rejected the same approval before expiry because the [nullifier](https://explorer.solana.com/address/4zxLs3tRjANUHmkDFxPezcEYmwQWpZm5fmiZANAFhNCL) already existed. |

## Remaining work in priority order

| Priority | Work | Evidence needed to close |
|---|---|---|
| P0 | Deploy the updated service | Verify trusted proxy hops, database permissions and per-client quotas. Run sign-in, session exchange, approval and replay checks on a dedicated production test project. |
| P1 | Release automation | Add npm provenance and run the quickstart against published versions in CI. |
| P1 | Protect signing and upgrade authority | Adopt managed key custody, rehearse master-key rotation, publish a verifiable program build and IDL, and move upgrades to multisig. |
| P1 | Establish operational readiness | Restore an isolated backup, reconcile revocations, measure recovery time, exercise alerts and load-test beyond the previous 50-concurrent baseline. |
| P1 | Expand assurance | Test physical phones, laptops and hardware keys. Add standardized known-answer vectors, automate validator integration in CI and commission an independent review. The [internal review](docs/security/review-2026-12-15.md) covers an earlier revision. |
| P2 | Expand integrations and account management | Hosted OAuth with PKCE and OIDC, custom domains, signed webhooks, organizations, roles, SSO, usage billing, Next.js helpers and React Native support |
| Research | Evaluate stronger private verification | Benchmark in-circuit WebAuthn verification and alternative proof systems before making additional assurance claims. |

Operational references include the [deployment guide](docs/deployment.md), [architecture](ARCHITECTURE.md), [threat model](THREAT_MODEL.md), [security policy](SECURITY.md) and [roadmap](ROADMAP.md).

## Acceptance evidence by feature

The browser baseline used a production build with CSP enabled, an isolated database and a Chromium virtual authenticator. The remaining rows identify separate tests or manual checks.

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
| 12 | Independent verifier validates it | Server verification passed. Independent offline verification is documented but has no packaged helper. | steps 11-12 |
| 13 | Revoked credential or replayed nullifier rejected | Working | steps 13a, 13b; `api.test.ts` stale_root |
| 14 | ML-DSA signature generated and verified | Working | `token.test.ts` (OpenSSL ↔ noble), playground |
| 15 | Tampered PQ signature rejected | Working | `token.test.ts`, playground |
| 16 | ML-KEM encaps/decaps tests | Working (playground round trip + implicit rejection; OpenSSL timings in bench) | `playground.mjs`, `docs/benchmarks` |
| 17 | Hybrid TLS negotiated and measured | Working | `scripts/pq-tls.mjs`: `openssl s_client` reports X25519MLKEM768 |
| 18 | Solana verifier validates on localnet/devnet | Localnet passed including replay rejection. Devnet remains unverified. | `apps/web/tests/solana.e2e.test.ts`; `anchor test` 8/8; Rust unit 3/3 |
| 19 | Dashboard shows real project activity | Working | step 19 |
| 20 | Docs examples work without undocumented steps | Working for the quickstart and example app (followed by the E2E script) | `acceptance.mjs` |
