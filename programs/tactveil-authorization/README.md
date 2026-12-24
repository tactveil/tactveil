# tactveil_authorization (Solana / Anchor)

**Status:** built with Anchor 1.2.2 (anchor-lang 1.2.2) and Solana CLI 4.x. 3 Rust unit tests and
8 localnet integration tests pass, plus a full-chain test (`apps/web/tests/solana.e2e.test.ts`) in which
Tactveil's real issuer key attests a passkey approval that this program verifies (20,639 compute units).
Deployed to Solana mainnet on 16 December 2026: program `8r79y1XKnW82jo5PoG8khtuMKCiq69Cj3qHJsP3p42SV` (slot 482137518, upgrade authority `8dvTxJmHtEkBR5TXgkZtqzKu6gXirBCo7bT9bFaNFSL`). [Issuer initialization](https://explorer.solana.com/tx/3ore2jwBSJ5xNdQyautqKsFQuhk5cYYnDyPPNbmVZbUctEChdFqG9NHQD31EKjkB2QenGeKiusFref3yoHZnC4K8) finalized at Solana mainnet slot 485367933. The [passkey approval](https://explorer.solana.com/tx/tgd3KXVy9Dw5TVxEYyUruTfD1nqKoJFEE4UM5b9sEufiBXL2Lroq9nhhaaLg4AbtptX6EZQkxzJtbDHUVo5hvSp) finalized at slot 485371551. A mainnet simulation at slot 485371674 rejected the same approval before expiry because the [nullifier](https://explorer.solana.com/address/4zxLs3tRjANUHmkDFxPezcEYmwQWpZm5fmiZANAFhNCL) already existed.

Program id (keypair in `target/deploy/`, not committed): `8r79y1XKnW82jo5PoG8khtuMKCiq69Cj3qHJsP3p42SV`.

The program lets a Solana program or transaction consume a Tactveil authorization exactly once.
The Tactveil issuer signs a fixed 193-byte message with its Ed25519 key. The program checks that
signature through the Ed25519 precompile and records the nonce in a nullifier PDA.
ML-DSA signatures from the off-chain TVA1 token cannot be verified on-chain, so only Ed25519 is used here.

## Build, test, deploy

```sh
cd programs/tactveil-authorization
npm install                         # test deps (mocha, tsx, @anchor-lang/core)
anchor build                        # first build on a new machine: then `anchor keys sync` and build again
cargo test -p tactveil_authorization  # Rust unit tests (parser, message layout)
anchor test --validator legacy      # solana-test-validator + tests/tactveil-authorization.ts

# From this directory in the monorepo, run Anchor and the full API flow
# using a disposable wallet, validator and ledger on loopback.
../../scripts/test-localnet.sh

# devnet (needs ~2 devnet SOL in the wallet: https://faucet.solana.com)
solana program deploy -u devnet --program-id target/deploy/tactveil_authorization-keypair.json \
  target/deploy/tactveil_authorization.so
```

After you deploy, call `initialize(issuer_pubkey, cluster_tag)` from the program's upgrade
authority. That account becomes the admin. Cluster tags: 0 localnet, 1 devnet, 2 mainnet.

## Message format (v1, 193 bytes)

| offset | size | field |
|-------:|-----:|-------|
| 0 | 24 | ASCII `tactveil/solana-authz/v1` |
| 24 | 32 | program id |
| 56 | 1 | cluster tag |
| 57 | 32 | action digest |
| 89 | 32 | authority pubkey (must sign the transaction) |
| 121 | 32 | recipient pubkey |
| 153 | 32 | nonce (seed of the nullifier PDA) |
| 185 | 8 | expires_at, i64 little-endian unix seconds |

Rust: `src/message.rs`. TypeScript: `buildAuthorizationMessage` in `packages/solana`.

## Instructions

- `initialize(issuer: [u8;32], cluster_tag: u8)`: only the upgrade authority can call it, and the payer becomes the admin.
- `set_issuer`, `set_admin`, `set_paused`: admin only. `set_issuer` increments `config.version`.
- `verify_and_consume({ action_digest, nonce, expires_at })`. Accounts: config, nullifier, authority (signer), recipient, instructions sysvar, system program.
  The instruction immediately before it must be the Ed25519 precompile instruction. `buildVerifyInstructions` in `@tactveil/solana` returns both instructions in the right order.

## Threat notes

- **Ed25519 check in the same transaction.** The runtime verifies precompile signatures before any program runs, and a failing signature aborts the whole transaction. The program then reads the previous instruction through the instructions sysvar.
- **Unrelated signature instructions are rejected.** The precompile only proves that *some* key signed *some* bytes. The program also requires:
  - exactly one signature;
  - all three `*_instruction_index` fields set to `u16::MAX`, so the data must be inside that instruction and cannot point into attacker-controlled bytes elsewhere;
  - every offset in bounds;
  - pubkey equal to `config.issuer`;
  - message equal, byte for byte, to the expected message.
- **Account substitution.**
  - The authority must sign, and its key is in the message.
  - The recipient key is in the message.
  - Config is a PDA checked by seeds and bump.
  - The nullifier PDA is derived from the signed nonce.
- **Replay.** The nullifier is created with `init`, so a second consume of the same nonce fails. The program id and cluster tag in the message stop replay against another deployment or cluster.
- **Nullifier squatting.** Only someone with a valid issuer signature for that exact nonce and authority can create the nullifier.
- **Atomicity.** Put `verify_and_consume` in the same transaction as the protected action, or CPI into it. Solana transactions are atomic.
- **CPI caveat.** The instructions sysvar reports the top-level index. Under CPI, the Ed25519 instruction must come directly before the integrator's top-level instruction.
- **Expiry.** The program compares `expires_at` with `Clock::unix_timestamp`. Validator clock drift is a few seconds, so choose short but not tight windows.
- **Admin key.** The admin can rotate the issuer and pause the program. Keep the admin key on a multisig. `set_admin` is single-step.
