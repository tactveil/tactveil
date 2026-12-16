# 0003: TVA1 instead of JWT/JWS

**Context.** Hybrid signatures need every mandated signature to verify. JWS JSON serialization allows multiple signatures, but common libraries accept any one, and PQ `alg` identifiers are still settling.
**Decision.** A minimal compact format: header lists `algs`; detached signatures follow in order; a domain-separated signing input; verifier-side `requiredAlgs` policy. Spec in docs/protocol.
**Consequences.** Integrators use `@tactveil/server` (or the ~100-line reference verifier) rather than generic JWT libraries. Downgrade semantics are unambiguous.
