# Private authorization: assumptions and visibility

**Construction.** Semaphore v4. Each member holds an EdDSA-BabyJubJub identity generated in their browser. The commitment `Poseidon(pubkey)` is a leaf in a LeanIMT Poseidon Merkle tree. A proof shows knowledge of a secret whose commitment is in the tree with root R. It outputs the nullifier `Poseidon(scope, secret)` and binds `message`.

**Binding.** `message` commits to the project, action digest, challenge ID and expiry. `scope` commits to the project, action and either a developer scope key or the challenge ID. Tactveil checks both against the stored challenge before accepting.

**Revocation and root versioning.** Revoked leaves are set to zero in place, and a new root is published with `revocation = true`. A proof is accepted only if its root is (a) at or after the latest revocation root, and (b) the latest root or less than one hour old. Older roots never bypass revocation.

**Trusted issuer.** Enrollment requires a passkey-approved Verify authorization bound to the commitment. Tactveil therefore knows which subject enrolled which commitment. Tactveil also sees each verification request (nullifier, scope, timing) but cannot link it to a commitment from the proof alone. Timing and network correlation remain possible for an observer with both views.

| Party | Sees |
|---|---|
| Tactveil (issuer + verifier) | subject ↔ commitment at enrollment; group membership; nullifiers, scopes and times at verification |
| Integrating backend | valid/invalid, nullifier, scope, root version, the action and payload it sent |
| Public observers | nothing, unless the application publishes proofs |

**Not proven.** A fresh biometric check (secrets live in localStorage), quantum resistance (BN254), or hiding of payload values, IPs or timing.

**Multi-device and recovery.** Each device enrolls its own commitment (each approved by a passkey), or the user exports and imports the secret. Losing the secret is not an account takeover path: re-enrollment requires a passkey approval.

**Higher assurance, not implemented.** Verifying a WebAuthn P-256 assertion inside the circuit would bind fresh user verification without issuer mediation. This is evaluated in ROADMAP.md.
