use anchor_lang::prelude::*;

pub const CONFIG_SEED: &[u8] = b"config";
pub const NULLIFIER_SEED: &[u8] = b"nullifier";

/// Singleton PDA, seeds [b"config"]. Being a PDA checked with `seeds` + stored `bump` means a
/// caller cannot substitute an attacker-made account holding a different issuer key.
#[account]
#[derive(InitSpace)]
pub struct Config {
    pub admin: Pubkey,
    /// Raw Ed25519 public key of the Tactveil issuer.
    pub issuer: [u8; 32],
    /// 0 localnet, 1 devnet, 2 mainnet. Fixed at initialize; bound into every signed message.
    pub cluster_tag: u8,
    /// Issuer key version: starts at 1, incremented on every set_issuer.
    pub version: u32,
    pub paused: bool,
    pub bump: u8,
}

/// One per consumed nonce, seeds [b"nullifier", nonce]. Created with `init`, so a second
/// consume of the same nonce fails because the account already exists (replay prevention).
#[account]
#[derive(InitSpace)]
pub struct Nullifier {
    pub authority: Pubkey,
    pub consumed_at: i64,
    pub bump: u8,
}

#[event]
pub struct AuthorizationConsumed {
    pub authority: Pubkey,
    pub recipient: Pubkey,
    pub action_digest: [u8; 32],
    pub nonce: [u8; 32],
    pub expires_at: i64,
    pub consumed_at: i64,
    pub issuer_version: u32,
}
