# 0006: Issuer-mediated enrollment

**Decision.** Enrollment requires a Verify authorization of `tactveil.private.enroll` with payload `{commitment}`, consumed once. Secrets are generated and kept client-side.
**Why.** It proves the enrolling party controls a passkey for a real subject, and it binds that approval to exactly one commitment.
**Trade-off.** Tactveil (the issuer) can link subjects to commitments. Verifiers and observers cannot. Documented in docs/security/private-authorization.md. We do not claim the system is trustless or unlinkable to the issuer.
