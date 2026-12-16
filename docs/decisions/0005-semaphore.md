# 0005: Semaphore v4 for private authorization

**Options considered.** Semaphore v4 (Circom/Groth16, audited circuits, maintained JS packages, browser proving, existing trusted setup); custom Circom circuits; Noir (UltraHonk, no per-circuit trusted setup, larger proofs and immature verifier on Solana); STARK membership (transparent, hash-based, larger proofs).
**Decision.** Semaphore v4: reviewed circuits, about 1 s browser proving, 5 ms verification, nullifier and scope semantics matching our needs, and Groth16 verifiable on Solana via groth16-solana later.
**Consequences.** Classical security (BN254), reliance on the Semaphore trusted setup ceremony. A transparent option is on the roadmap.
