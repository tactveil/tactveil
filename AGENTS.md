# Tactveil: notes for coding agents

- Monorepo, pnpm 11 workspaces. Service: `apps/web` (Next.js 16; read `apps/web/AGENTS.md` and `node_modules/next/dist/docs/` before Next-specific changes). SDKs: `packages/{sdk,server,solana}`.
- Packages export TypeScript source (`exports: ./src/index.ts`) and run under Node's type stripping. Use no enums or parameter properties (`erasableSyntaxOnly`).
- All API endpoints live in `apps/web/lib/api.ts` (one table). Add the summary in `lib/api-docs.ts`; the docs page and OpenAPI document are generated from both.
- Every tenant query filters on `project_id`. Dashboard code must go through `ownedProject()`.
- Atomic consumption uses single SQL statements (`DELETE … RETURNING`, `UPDATE … WHERE consumed_at IS NULL`, unique inserts). Keep it that way.
- Never implement cryptographic primitives. Use OpenSSL via `node:crypto` on the server and `@noble/*` in browsers.
- Never claim quantum resistance for P-256, Ed25519, Groth16 or Solana signatures.
- Tests: `pnpm -r test`; E2E scripts in `tests/e2e` need `pnpm dev` running.
- Design tokens: `apps/web/app/globals.css`. Green and red mean real verification results only.
