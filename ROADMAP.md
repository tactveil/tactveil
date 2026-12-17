# Roadmap

Ordered by what unblocks shipping, then by security value.

1. **Solana**: initialize the deployed mainnet verifier, verify an approval and replay rejection, wire the playground, publish a verifiable build, move the upgrade authority to a multisig.
2. **Hosted sign-in**: OAuth 2.0 authorization code + PKCE and OIDC ID tokens; customer-owned auth domains; exact redirect URI allowlists.
3. **Webhooks**: HMAC-signed with timestamp and replay window; SSRF-safe delivery (https only, DNS resolved and checked against private ranges, no redirects).
4. **Organizations and teams**: members, roles, dashboard SSO.
5. **Operations**: KMS/HSM-backed issuer keys; master-key rotation tooling; PostgreSQL row-level security as defense in depth; OpenTelemetry traces; audit-log export.
6. **Cryptography**: NIST ACVP KATs in CI; ML-DSA-87 option (see docs/decisions/0004); in-circuit WebAuthn (P-256) verification for issuer-free fresh user verification, benchmarked against Noir/Circom; STARK-based membership for a transparent, hash-based option.
7. **SDKs**: publish to npm; `@tactveil/nextjs` helpers; React Native.
8. **Billing**: plan limits on metered events (already recorded per project).
