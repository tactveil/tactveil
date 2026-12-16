use anchor_lang::prelude::*;

/// Message the issuer signs with Ed25519 (193 bytes). Mirror: packages/solana/src/index.ts.
///
/// | offset | size | field                                   |
/// |--------|------|-----------------------------------------|
/// |      0 |   24 | b"tactveil/solana-authz/v1"             |
/// |     24 |   32 | program id                              |
/// |     56 |    1 | cluster tag (0 localnet/1 devnet/2 main) |
/// |     57 |   32 | action digest                           |
/// |     89 |   32 | authority (transaction signer)          |
/// |    121 |   32 | recipient                               |
/// |    153 |   32 | nonce (nullifier seed)                  |
/// |    185 |    8 | expires_at, i64 little-endian           |
///
/// The domain string keeps these signatures disjoint from the off-chain TVA1 token
/// ("tactveil/authz/v1\n"). Program id + cluster tag stop a signature for one deployment or
/// cluster being replayed against another. Authority + recipient stop account substitution.
pub const DOMAIN: &[u8; 24] = b"tactveil/solana-authz/v1";
pub const MESSAGE_LEN: usize = 193;

pub struct AuthorizationMessage<'a> {
    pub program_id: &'a Pubkey,
    pub cluster_tag: u8,
    pub action_digest: &'a [u8; 32],
    pub authority: &'a Pubkey,
    pub recipient: &'a Pubkey,
    pub nonce: &'a [u8; 32],
    pub expires_at: i64,
}

impl AuthorizationMessage<'_> {
    pub fn to_bytes(&self) -> [u8; MESSAGE_LEN] {
        let mut m = [0u8; MESSAGE_LEN];
        m[0..24].copy_from_slice(DOMAIN);
        m[24..56].copy_from_slice(self.program_id.as_ref());
        m[56] = self.cluster_tag;
        m[57..89].copy_from_slice(self.action_digest);
        m[89..121].copy_from_slice(self.authority.as_ref());
        m[121..153].copy_from_slice(self.recipient.as_ref());
        m[153..185].copy_from_slice(self.nonce);
        m[185..193].copy_from_slice(&self.expires_at.to_le_bytes());
        m
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn layout_matches_documented_offsets() {
        let (p, a, r) = (Pubkey::new_from_array([1; 32]), Pubkey::new_from_array([2; 32]), Pubkey::new_from_array([3; 32]));
        let m = AuthorizationMessage { program_id: &p, cluster_tag: 1, action_digest: &[4; 32], authority: &a, recipient: &r, nonce: &[5; 32], expires_at: -2 }.to_bytes();
        assert_eq!(&m[0..24], DOMAIN);
        assert_eq!(m[24], 1);
        assert_eq!(m[56], 1);
        assert_eq!(m[57], 4);
        assert_eq!(m[89], 2);
        assert_eq!(m[121], 3);
        assert_eq!(m[153], 5);
        assert_eq!(&m[185..193], &(-2i64).to_le_bytes());
    }
}
