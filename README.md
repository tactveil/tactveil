<p align="center"><img src="docs/brand/avatar-400.png" width="120" height="120" alt="Tactveil"></p>

<h1 align="center">Tactveil</h1>

<p align="center"><strong>Passkeys and single-use approvals for web applications.</strong><br>
Passkey sign-in, per-action approvals, zero-knowledge membership proofs and post-quantum signatures, through one browser SDK and one server SDK.</p>

<p align="center">
<a href="https://github.com/tactveil/tactveil/actions/workflows/ci.yml"><img src="https://github.com/tactveil/tactveil/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-a7b2ff" alt="License: Apache-2.0"></a>
<a href="https://explorer.solana.com/address/8r79y1XKnW82jo5PoG8khtuMKCiq69Cj3qHJsP3p42SV"><img src="https://img.shields.io/badge/Solana-mainnet-a7b2ff" alt="Solana mainnet program"></a>
</p>

<p align="center"><a href="https://tactveil.com">Website</a> · <a href="https://tactveil.com/playground">Playground</a> · <a href="https://tactveil.com/playground#satrush">SatRush approval demo</a> · <a href="https://tactveil.com/jellyjelly">JellyJelly tip demo</a> · <a href="https://tactveil.com/verify">Verify it yourself</a> · <a href="https://tactveil.com/docs">Docs</a></p>

## Check the live service

[API index](https://tactveil.com/api) · [REST reference](https://tactveil.com/docs) · [OpenAPI](https://tactveil.com/api/openapi)

Both SDK clients default to `https://tactveil.com`. [API health](https://tactveil.com/api/v1/health) checks database connectivity and the active issuer key pair. [OpenAPI](https://tactveil.com/api/openapi) documents the integration endpoints.

Install the [browser SDK](https://www.npmjs.com/package/@tactveil/sdk), [server SDK](https://www.npmjs.com/package/@tactveil/server) or [Solana SDK](https://www.npmjs.com/package/@tactveil/solana) from npm. The server checks both signatures by default. The Solana program checks Ed25519 only. [Issuer initialization](https://explorer.solana.com/tx/3ore2jwBSJ5xNdQyautqKsFQuhk5cYYnDyPPNbmVZbUctEChdFqG9NHQD31EKjkB2QenGeKiusFref3yoHZnC4K8) finalized at Solana mainnet slot 485367933. The [passkey approval](https://explorer.solana.com/tx/tgd3KXVy9Dw5TVxEYyUruTfD1nqKoJFEE4UM5b9sEufiBXL2Lroq9nhhaaLg4AbtptX6EZQkxzJtbDHUVo5hvSp) finalized at slot 485371551. A mainnet simulation at slot 485371674 rejected the same approval before expiry because the [nullifier](https://explorer.solana.com/address/4zxLs3tRjANUHmkDFxPezcEYmwQWpZm5fmiZANAFhNCL) already existed.

## Tactveil × SatRush

<a href="https://tactveil.com/playground#satrush"><img src="docs/brand/satrush-x.png" width="600" alt="Tactveil × SatRush. Pick a tile. Approve it once."></a>

[Try the demo](https://tactveil.com/playground#satrush) with a temporary Playground passkey. Load an active round, pick a tile and approve a simulated 1 USDC deployment. The server checks that the round is still active and accepts the approval once, only for that tile and amount.

This unofficial demo reads [SatRush’s public round feed](https://api.satrush.io/api/v1/rounds?limit=3). It never connects to a wallet or submits a transaction. If the round closes while you approve, load a new round and try again.

[Download the announcement graphic](docs/brand/satrush-x.png) · [Alternate graphic](docs/brand/satrush-x-alt.png)

## How verification works

- **Live signing keys.** `curl https://tactveil.com/api/v1/keys` returns the issuer keys and a manifest signed with SLH-DSA (FIPS 205). [/verify](https://tactveil.com/verify) checks that signature in your browser with an independent implementation, and gives an OpenSSL script for your own machine.
- **Action approvals** carry Ed25519 and ML-DSA-65 signatures. The default verification policy requires both. See [docs/protocol/authorization-token.md](docs/protocol/authorization-token.md).
- **On-chain verifier on Solana mainnet:** [`8r79y1XKnW82jo5PoG8khtuMKCiq69Cj3qHJsP3p42SV`](https://explorer.solana.com/address/8r79y1XKnW82jo5PoG8khtuMKCiq69Cj3qHJsP3p42SV). The [integration test](apps/web/tests/solana.e2e.test.ts) covers approval and replay rejection on a local validator. See [deployment status](BUILD_STATUS.md) for issuer configuration. Source in [programs/tactveil-authorization](programs/tactveil-authorization).
- **Device verification.** The authenticator checks the user locally. Tactveil receives a signed WebAuthn response without biometric samples.

## Install the SDKs

For npm releases, choose the packages for your application. Keep the server SDK and secret key on your backend.

```bash
npm install @tactveil/sdk
npm install @tactveil/server
npm install @tactveil/solana @solana/web3.js@1
```

[Publisher on npm](https://www.npmjs.com/~tactveil) · [Browser and React](packages/sdk/README.md) · [Node.js](packages/server/README.md) · [Solana](packages/solana/README.md)

For a source checkout, follow the [local quickstart](#quickstart-local). The [package consumer test](scripts/test-packages.sh) builds and installs all three archives without requiring a registry release.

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
pnpm install --frozen-lockfile
pnpm --filter @tactveil/sdk build
pnpm dev                     # http://localhost:3000. Embedded Postgres; no setup.
```

1. Open http://localhost:3000/signup and create a developer account with a passkey.
2. Create a project with authorized origin `http://localhost:4000`. Copy both keys.
3. `cp examples/vanilla-js/.env.example examples/vanilla-js/.env`, then paste the keys.
4. `pnpm example`, then open http://localhost:4000.

Several local projects share the `localhost` relying-party ID, so your passkey manager may offer passkeys from other local projects. To keep them apart, give the example its own host: use the origin `http://example.localhost:4000` and set `APP_ORIGIN=http://example.localhost:4000`.

## Integration in brief

The [example app](examples/vanilla-js) connects the browser and backend. Start a passkey prompt from a user action. Use `signUp()` for a new account and `signIn()` for a returning user.

```ts
import { Tactveil } from "@tactveil/sdk";

const auth = new Tactveil(publishableKey);
const { code } = await auth.signIn();
// Send the one-time code to your backend to create a session.
```

On the backend, exchange the code and associate the returned subject with your application session.

```ts
import { TactveilServer } from "@tactveil/server";

const server = new TactveilServer({ secretKey: process.env.TACTVEIL_SECRET_KEY! });
const { subject, session } = await server.exchangeCode(code);
```

For an approval, ask the browser to call `auth.authorize({ action, payload })`. On the backend, reconstruct the expected action and payload from your application records. Call `server.verifyAuthorization(authorization, { subject, action, payload })` with the signed-in subject before executing the action once.

[Integration guide](https://tactveil.com/docs) · [OpenAPI specification](https://tactveil.com/api/openapi) · [Signing keys](https://tactveil.com/api/v1/keys)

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

## Deployment

See the [deployment guide](docs/deployment.md) for database, proxy, TLS and recovery checks.

```bash
export TACTVEIL_MASTER_KEY="${TACTVEIL_MASTER_KEY:?Load the deployment key from your secret manager}"
docker compose -f infrastructure/docker/compose.yml up --build
```

Required environment: `DATABASE_URL`, `TACTVEIL_MASTER_KEY`, `TACTVEIL_ORIGIN`, `TACTVEIL_RP_ID`. See [.env.example](.env.example). Terminate TLS in front of the service with OpenSSL 3.5 or later, or another stack that offers X25519MLKEM768.

## Documents

[ARCHITECTURE.md](ARCHITECTURE.md), [THREAT_MODEL.md](THREAT_MODEL.md), [CRYPTOGRAPHY.md](CRYPTOGRAPHY.md), [SECURITY.md](SECURITY.md), [BUILD_STATUS.md](BUILD_STATUS.md), [ROADMAP.md](ROADMAP.md), [docs/decisions](docs/decisions), [docs/protocol](docs/protocol).

## License

[Apache-2.0](LICENSE). Security reports: see [SECURITY.md](SECURITY.md).
