# 0002: PostgreSQL only

**Context.** The brief suggests Redis for challenges, rate limiting and caching.
**Decision.** Challenges, one-time codes, authorizations and nullifiers use single-statement atomic operations in Postgres. Rate limiting is per instance for now (noted as a shortcut in `lib/http.ts`). Development uses PGlite, an embedded Postgres engine running the same SQL. No ORM: a 40-line adapter over parameterized SQL.
**Consequences.** One stateful dependency. Multi-instance deployments need a shared limiter (roadmap). Postgres write load per authentication is a few small rows.
