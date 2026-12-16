# Architecture

One service, one database, two SDKs, an optional Solana program.

```
Browser (customer site) ── @tactveil/sdk ── publishable key + Origin ──┐
Customer backend ───────── @tactveil/server ── secret key (no Origin) ─┤
                                                                       ▼
                    apps/web (Next.js 16 on Node 24.7+)
                      /api/v1/client/*   browser endpoints, per-project CORS
                      /api/v1/*          server endpoints
                      /api/playground/*  same-origin demo backend
                      /dashboard         developer console (server actions)
                      /, /docs, …        site, docs, playground
                      lib/               flows, passkeys, private, crypto, tenancy
                                                                       │
                    PostgreSQL ◄──────────────────────────────────────┘
                    (PGlite embedded engine in development, same SQL)

Optional: Solana tactveil_authorization program ◄── @tactveil/solana instructions
```

## Request flows

- **Sign-in.** `client/authentication/options` stores a challenge. The browser runs WebAuthn. `client/authentication/verify` deletes the challenge atomically and verifies with SimpleWebAuthn, then issues a 2-minute one-time code. The backend calls `sessions/exchange` with its secret key and gets back a subject and session.
- **Approval.** `client/authorization/options` computes the action digest and derives the WebAuthn challenge from it. `verify` checks the assertion and signs TVA1 (Ed25519 + ML-DSA-65) with the active issuer keys. The backend verifies offline, then calls `authorizations/consume` (an atomic `UPDATE … WHERE consumed_at IS NULL`).
- **Private.** Enrollment is an approval of `tactveil.private.enroll` bound to the commitment. Each enrollment or revocation publishes a root version. Challenges carry message and scope. Verification checks binding, root acceptability and the Groth16 proof, then inserts the nullifier (unique key), then consumes the challenge.

## Data model

`lib/schema.sql`. Every tenant row carries `project_id`, and every query filters on it. Developers own projects; dashboard reads and writes go through `ownedProject(developerId, projectId)`.

## Why this shape

See docs/decisions. In short: a single deployable keeps operations simple; Postgres single-statement atomicity replaces Redis for challenges and nullifiers; reviewed libraries only; offline verification keeps Tactveil off the hot path of integrators' authorization checks.

## Scaling path

The service is stateless apart from the per-instance rate limiter and the in-process caches of decrypted issuer keys. Next steps:
1. Move the rate limiter to a shared store.
2. Use a managed Postgres with a connection pooler.
3. Move issuer keys to KMS/HSM, replacing the `seal`/`open` envelope in `lib/crypto.ts`.
4. Split `/api/v1` into its own deployment if traffic differs from the dashboard's.
