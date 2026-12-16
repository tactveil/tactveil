use anchor_lang::prelude::*;

/// Every rejection path has its own code (6000 + variant index) so clients and tests can
/// tell exactly why an authorization was refused.
#[error_code]
pub enum AuthzError {
    #[msg("Program is paused")]
    Paused,
    #[msg("Authorization has expired")]
    Expired,
    #[msg("Unknown cluster tag (0 localnet, 1 devnet, 2 mainnet)")]
    InvalidClusterTag,
    #[msg("Signer is not authorized for this action")]
    Unauthorized,
    #[msg("New admin must not be the default public key")]
    InvalidAdmin,
    #[msg("No instruction precedes verify_and_consume in this transaction")]
    MissingEd25519Instruction,
    #[msg("Preceding instruction is not the Ed25519 signature-verify precompile")]
    NotEd25519Program,
    #[msg("Ed25519 instruction must verify exactly one signature")]
    InvalidSignatureCount,
    #[msg("Ed25519 instruction data is malformed or an offset is out of bounds")]
    MalformedEd25519Instruction,
    #[msg("Ed25519 offsets must point into the Ed25519 instruction itself (index u16::MAX)")]
    InvalidInstructionIndex,
    #[msg("Signature was not made by the configured issuer key")]
    IssuerMismatch,
    #[msg("Signed message does not match this program, cluster, authority, recipient, nonce or expiry")]
    MessageMismatch,
}
