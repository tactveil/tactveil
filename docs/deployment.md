# Deploying Tactveil

## Prepare the service

Use Node 26 and the pnpm version in the root manifest. Run `pnpm install --frozen-lockfile`, then `pnpm build`. The web build fetches Google Fonts. Start the service with `pnpm --filter @tactveil/web start`.

Use the host secret store for the variables in [.env.example](../.env.example). Set the public HTTPS origin and issuer to the canonical deployment URL and the RP ID to its hostname. Changing the RP ID can strand existing passkeys. Both SDKs default to `https://tactveil.com`. Self-hosted clients must set browser `apiUrl` and server `baseUrl` to the origin without the API path.

Use managed PostgreSQL over TLS. The service applies [schema.sql](../apps/web/lib/schema.sql) on connection. Verify schema permissions and the presence of the rate_windows table and expiry index in staging before rollout. Leave TACTVEIL_ALLOW_EMBEDDED_DB unset in production. Size the database pool for the maximum number of replicas.

Generate a 32-byte base64 master key once per environment and keep it separate from database backups. All replicas need the same key to open issuer keys and derive quota buckets. Replacing it without re-encrypting the issuer records breaks signing. Leave admin operations disabled unless needed.

## Configure ingress

Set TACTVEIL_TRUSTED_PROXIES to the number of trusted hops that append client addresses to X-Forwarded-For. Ensure clients cannot reach the origin around these proxies. Confirm the chain with controlled requests from two clients before enabling limits in production. Zero, missing or malformed addresses share the direct bucket. X-Real-IP is ignored.

PostgreSQL admits 120 requests per minute per client and v1 endpoint. Unknown endpoints share a bucket. Separate shared budgets apply to admin operations (10), playground actions (60) and dashboard sign-in and sign-up (120). The service stores keyed digests of scope and address. Expired windows reset on use and are removed in batches during traffic. Monitor database latency, 429 rates and table size. Apply upstream traffic controls to protect database capacity.

## Verify a release

Check the public endpoints and certificate from outside the deployment.

```sh
curl -fsS https://tactveil.com/api/v1/capabilities
curl -fsS https://tactveil.com/api/v1/keys
openssl s_client -connect tactveil.com:443 -servername tactveil.com -verify_return_error -tls1_3 -groups X25519MLKEM768 -brief </dev/null
```

The local TLS benchmark uses loopback. A successful public handshake establishes support for the tested connection. Check the manifest against a previously trusted anchor, then exercise registration, session exchange and a one-time approval on a dedicated test tenant. Verify duplicate consumption fails. Check the status page, application error rates and database pool saturation.

Keep Solana display settings unset until the intended cluster, program and issuer have been confirmed. Program deployment alone does not prove a successful approval. Run `scripts/test-localnet.sh` after compiling the program and installing its test dependencies. It uses disposable keys and a temporary ledger.

## Recovery

Restore a backup into an isolated database. Use the matching master key, verify the expected issuer fingerprints and confirm old sessions and authorizations cannot be replayed after recovery. Reconcile revocations and consumption records created after the backup before reopening traffic. Test the previous build against the restored schema and record recovery time. Never copy production keys or tenant data into development.
