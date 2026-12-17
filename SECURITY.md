# Security policy

## Reporting

Report vulnerabilities privately through GitHub: [Security → Report a vulnerability](https://github.com/tactveil/tactveil/security/advisories/new). Include reproduction steps and affected versions. Please do not test against projects you do not own, run denial-of-service tests, or access other users' data. We aim to acknowledge reports within 3 business days.

## Status

- The Solana program is tested end to end on a local validator, including replay, expiry, wrong issuer, recipient substitution, missing and foreign-instruction signatures, and unauthorized admin changes.

## Operational requirements for production

1. `TACTVEIL_MASTER_KEY`: 32 random bytes from a secret manager, never stored with the database. Rotating it requires re-encrypting `issuer_keys` (planned tooling).
2. Managed PostgreSQL with encryption at rest, backups and tested restores.
3. TLS 1.3 at the edge, with X25519MLKEM768 enabled.
4. Configure trusted proxy hops for the [shared database rate limiter](docs/deployment.md).
5. No production credentials in the repository. `.env*` files are gitignored, and CI runs gitleaks.

## Incident response

1. Revoke affected API keys (dashboard) and sessions.
2. If issuer keys may be exposed: `POST /api/admin/rotate-keys`, then `POST /api/admin/revoke-key {"kid": "<old>"}` (both with `Authorization: Bearer $TACTVEIL_ADMIN_TOKEN`). Only retired keys can be revoked, so the active pair is never left empty. Verifiers stop accepting it on their next key refresh (at most 5 minutes with `@tactveil/server`).
3. Publish a changelog entry and notify affected developers.
