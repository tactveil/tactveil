<p align="center"><img src="docs/brand/avatar-400.png" width="120" height="120" alt="Tactveil"></p>

<h1 align="center">Tactveil</h1>

<p align="center"><strong>Biometric security that never sees a biometric.</strong><br>
Passkey sign-in, per-action approvals, zero-knowledge membership proofs and post-quantum signatures, through one browser SDK and one server SDK.</p>

<p align="center">
<a href="https://github.com/tactveil/tactveil/actions/workflows/ci.yml"><img src="https://github.com/tactveil/tactveil/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-a7b2ff" alt="License: Apache-2.0"></a>
<a href="https://explorer.solana.com/address/8r79y1XKnW82jo5PoG8khtuMKCiq69Cj3qHJsP3p42SV"><img src="https://img.shields.io/badge/Solana-mainnet-a7b2ff" alt="Solana mainnet program"></a>
</p>

<p align="center"><a href="https://tactveil.com">Website</a> · <a href="https://tactveil.com/playground">Playground</a> · <a href="https://tactveil.com/verify">Verify it yourself</a> · <a href="https://tactveil.com/docs">Docs</a></p>

## Check it without trusting us

- **Live signing keys.** `curl https://tactveil.com/api/v1/keys` returns the issuer keys and a manifest signed with SLH-DSA (FIPS 205). [/verify](https://tactveil.com/verify) checks that signature in your browser with an independent implementation, and gives an OpenSSL script for your own machine.
- **Every authorization is signed twice**, with Ed25519 and ML-DSA-65 (FIPS 204); verifiers require both. See [docs/protocol/authorization-token.md](docs/protocol/authorization-token.md).
- **On-chain verifier on Solana mainnet:** [`8r79y1XKnW82jo5PoG8khtuMKCiq69Cj3qHJsP3p42SV`](https://explorer.solana.com/address/8r79y1XKnW82jo5PoG8khtuMKCiq69Cj3qHJsP3p42SV). Production issuer initialization is pending. Approval and replay rejection have been verified on localnet. Source in [programs/tactveil-authorization](programs/tactveil-authorization).
- **No biometric data, ever.** Face and fingerprint checks happen on the user's device; Tactveil stores public keys and signatures.

## Repositories

| Repository | What it is |
|---|---|
| [tactveil/tactveil](https://github.com/tactveil/tactveil) | This monorepo: service, website, docs and everything wired together |
| [tactveil/tactveil-program](https://github.com/tactveil/tactveil-program) | Solana verifier program (Anchor), live on mainnet |
| [tactveil/tactveil-sdk](https://github.com/tactveil/tactveil-sdk) | Browser SDK |
| [tactveil/tactveil-server](https://github.com/tactveil/tactveil-server) | Server SDK and TVA1 token verifier |
| [tactveil/tactveil-solana](https://github.com/tactveil/tactveil-solana) | TypeScript client for the on-chain verifier |

The component repositories are published from their folders here with full history (`scripts/sync-repos.sh`).

## What's in this repository

| Path | What it is |
|---|---|
| `apps/web` | The Tactveil service: REST API (`/api/v1`), developer dashboard, docs, playground and marketing site (Next.js 16, Node 24.7+) |
| `packages/sdk` | `@tactveil/sdk`: browser SDK (+ `@tactveil/sdk/react`) |
| `packages/server` | `@tactveil/server`: server SDK and the TVA1 token verifier |
| `packages/solana` | `@tactveil/solana`: message layout and instruction builder for the on-chain verifier |
| `programs/tactveil-authorization` | Anchor program: deployed on Solana mainnet (`8r79y1XKnW82jo5PoG8khtuMKCiq69Cj3qHJsP3p42SV`), tested end to end on localnet |
| `examples/vanilla-js` | A separate app (its own origin) that integrates Tactveil end to end |
| `tests/e2e` | Browser acceptance, playground and accessibility tests |
| `scripts/pq-tls.mjs` | Hybrid post-quantum TLS (X25519MLKEM768) negotiation and timing |
| `infrastructure/docker` | Dockerfile and compose file (PostgreSQL + Tactveil) |

## Quickstart (local)

Requirements: Node.js 24.7 or later (26 recommended), pnpm 11, and Chrome, Safari, Edge or Firefox.

```bash
pnpm install
pnpm --filter @tactveil/sdk build
pnpm dev                     # http://localhost:3000. Embedded Postgres; no setup.
```

1. Open http://localhost:3000/signup and create a developer account with a passkey.
2. Create a project with authorized origin `http://localhost:4000`. Copy both keys.
3. `cp examples/vanilla-js/.env.example examples/vanilla-js/.env`, then paste the keys.
4. `pnpm example`, then open http://localhost:4000.

Several local projects share the `localhost` relying-party ID, so your passkey manager may offer passkeys from other local projects. To keep them apart, give the example its own host: use the origin `http://example.localhost:4000` and set `APP_ORIGIN=http://example.localhost:4000`.

## Integration in brief

```ts
// browser
import { Tactveil } from "@tactveil/sdk";
const auth = new Tactveil("pk_test_…", { apiUrl: "https://your-tactveil" });
const { code } = await auth.signIn();
const { authorization } = await auth.authorize({ action: "withdraw", payload });

// server
import { TactveilServer } from "@tactveil/server";
const tv = new TactveilServer({ secretKey: process.env.TACTVEIL_SECRET_KEY, baseUrl: "https://your-tactveil" });
const { subject, session } = await tv.exchangeCode(code);
await tv.verifyAuthorization(authorization, { action: "withdraw", payload }); // hybrid-verified, single use
```

Full docs: `/docs` on a running instance. API spec: `/api/openapi`.

## Tests

Run the browser suites in a second terminal while `pnpm dev` is running.
The dashboard auth suite uses a virtual authenticator to cover registration,
sign-in, return URLs, missing passkeys, failed registration and in-app browsers.

```bash
pnpm --filter @tactveil/web lint
pnpm -r typecheck
pnpm -r test                                     # unit + API integration (embedded Postgres)
node tests/e2e/acceptance.mjs                    # example app integration
node tests/e2e/auth-flows.mjs                    # dashboard passkey flows
node tests/e2e/playground.mjs
node tests/e2e/a11y.mjs                          # axe-core, WCAG 2.2 AA
scripts/test-packages.sh                         # pack and install all SDKs in a temporary consumer
scripts/test-localnet.sh                         # after anchor build and program test dependency install
node scripts/pq-tls.mjs                          # hybrid PQ TLS negotiation
cd apps/web && node scripts/bench.mjs            # crypto baselines
```

## Production

See the [deployment guide](docs/deployment.md) for database, proxy, TLS and recovery checks.

```bash
export TACTVEIL_MASTER_KEY=$(openssl rand -base64 32)
docker compose -f infrastructure/docker/compose.yml up --build
```

Required environment: `DATABASE_URL`, `TACTVEIL_MASTER_KEY`, `TACTVEIL_ORIGIN`, `TACTVEIL_RP_ID`. See [.env.example](.env.example). Terminate TLS in front of the service with OpenSSL 3.5 or later, or another stack that offers X25519MLKEM768.

## Documents

[ARCHITECTURE.md](ARCHITECTURE.md), [THREAT_MODEL.md](THREAT_MODEL.md), [CRYPTOGRAPHY.md](CRYPTOGRAPHY.md), [SECURITY.md](SECURITY.md), [BUILD_STATUS.md](BUILD_STATUS.md), [ROADMAP.md](ROADMAP.md), [docs/decisions](docs/decisions), [docs/protocol](docs/protocol).

## License

[Apache-2.0](LICENSE). Security reports: see [SECURITY.md](SECURITY.md).
