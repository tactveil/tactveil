# Contributing to Tactveil

Thanks for helping. Tactveil is security infrastructure, so changes are judged first on correctness.

## Ground rules

- No new cryptographic primitives. Server code uses OpenSSL through `node:crypto`; browser code uses `@noble/*`.
- Never claim quantum resistance for P-256, Ed25519, Groth16 or Solana signatures in code, docs or UI.
- Every tenant query filters on `project_id`. Single-use resources are consumed in one SQL statement.
- Packages export TypeScript source and run under Node's type stripping: no enums and no parameter properties.

## Workflow

1. Fork, then branch from `main`.
2. `pnpm install`, then `pnpm --filter @tactveil/sdk build`.
3. Make the change with tests. Run `pnpm -r typecheck` and `pnpm -r test`; for UI or flow changes, also `pnpm dev` and the scripts in `tests/e2e`.
4. Open a pull request describing what changed and how you verified it. CI must be green.

Commit messages follow Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).

## Security issues

Do not open a public issue for a vulnerability. See [SECURITY.md](SECURITY.md).
