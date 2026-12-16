# 0004: Post-quantum parameter sets (open)

**Current.** ML-DSA-65 (NIST category 3) for authorization tokens, SLH-DSA-SHA2-128s for the trust anchor, ML-KEM-768 inside X25519MLKEM768 for TLS, as the brief proposed.
**New input.** Tooling surfaced a December 2026 U.S. government advisory that prefers ML-DSA-87 and ML-KEM-1024 (CNSA 2.0 alignment). The team has not reviewed it.
**Options.** (a) Keep 65 as default and add 87 as a per-project option: one algorithm value, about 1.3 KB larger tokens. (b) Switch the default to 87. The X25519MLKEM768 TLS group stays in either case.
**Owner decision needed.**
