use anchor_lang::prelude::*;

use crate::errors::AuthzError;

// Ed25519 precompile instruction data layout:
//   [0]      num_signatures u8
//   [1]      padding u8
//   [2..16]  Ed25519SignatureOffsets, 7 x u16 little-endian:
//            signature_offset, signature_instruction_index,
//            public_key_offset, public_key_instruction_index,
//            message_data_offset, message_data_size, message_instruction_index
//   [16..]   payload (pubkey, signature, message) addressed by the offsets
const HEADER_LEN: usize = 2;
const OFFSETS_LEN: usize = 14;
const PUBKEY_LEN: usize = 32;
const SIGNATURE_LEN: usize = 64;
/// Instruction index meaning "this same instruction's data".
const THIS_INSTRUCTION: u16 = u16::MAX;

fn read_u16(data: &[u8], at: usize) -> u16 {
    u16::from_le_bytes([data[at], data[at + 1]])
}

fn field(data: &[u8], offset: u16, len: usize) -> Result<&[u8]> {
    let start = offset as usize;
    let end = start.checked_add(len).ok_or(AuthzError::MalformedEd25519Instruction)?;
    Ok(data.get(start..end).ok_or(AuthzError::MalformedEd25519Instruction)?)
}

/// Accepts `data` (the precompile instruction's data) only if it verifies exactly one signature
/// whose public key is `issuer` and whose message is exactly `expected_message`, with every
/// offset pointing inside this same instruction.
///
/// The runtime has already checked the signature itself (a failing precompile aborts the whole
/// transaction before any program runs). What it does NOT check is *what* was signed and *by
/// whom*, so a transaction could carry a perfectly valid signature by some other key, over some
/// other message, or with offsets pointing at bytes in another instruction the attacker
/// controls. Requiring index == u16::MAX plus exact pubkey and exact message closes all three.
pub fn check_ed25519_data(data: &[u8], issuer: &[u8; 32], expected_message: &[u8]) -> Result<()> {
    require!(data.len() >= HEADER_LEN + OFFSETS_LEN, AuthzError::MalformedEd25519Instruction);
    require!(data[0] == 1, AuthzError::InvalidSignatureCount);

    let o = HEADER_LEN;
    let signature_offset = read_u16(data, o);
    let signature_ix = read_u16(data, o + 2);
    let pubkey_offset = read_u16(data, o + 4);
    let pubkey_ix = read_u16(data, o + 6);
    let message_offset = read_u16(data, o + 8);
    let message_size = read_u16(data, o + 10);
    let message_ix = read_u16(data, o + 12);

    require!(
        signature_ix == THIS_INSTRUCTION && pubkey_ix == THIS_INSTRUCTION && message_ix == THIS_INSTRUCTION,
        AuthzError::InvalidInstructionIndex
    );
    field(data, signature_offset, SIGNATURE_LEN)?; // bounds only; validity checked by the runtime
    let pubkey = field(data, pubkey_offset, PUBKEY_LEN)?;
    require!(message_size as usize == expected_message.len(), AuthzError::MessageMismatch);
    let message = field(data, message_offset, message_size as usize)?;

    require!(pubkey == issuer.as_slice(), AuthzError::IssuerMismatch);
    require!(message == expected_message, AuthzError::MessageMismatch);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const ISSUER: [u8; 32] = [9; 32];
    const MSG: [u8; 5] = *b"hello";

    /// Same layout web3.js Ed25519Program.createInstructionWithPublicKey produces.
    fn ix_data(pubkey: &[u8; 32], msg: &[u8], index: u16) -> Vec<u8> {
        let (pk_off, sig_off, msg_off) = (16u16, 48u16, 112u16);
        let mut d = vec![1u8, 0];
        for v in [sig_off, index, pk_off, index, msg_off, msg.len() as u16, index] {
            d.extend_from_slice(&v.to_le_bytes());
        }
        d.extend_from_slice(pubkey);
        d.extend_from_slice(&[0u8; 64]);
        d.extend_from_slice(msg);
        d
    }

    #[test]
    fn accepts_exact_issuer_and_message() {
        assert!(check_ed25519_data(&ix_data(&ISSUER, &MSG, u16::MAX), &ISSUER, &MSG).is_ok());
    }

    #[test]
    fn rejects_other_key_other_message_other_index_and_truncation() {
        assert!(check_ed25519_data(&ix_data(&[8; 32], &MSG, u16::MAX), &ISSUER, &MSG).is_err());
        assert!(check_ed25519_data(&ix_data(&ISSUER, b"hellO", u16::MAX), &ISSUER, &MSG).is_err());
        assert!(check_ed25519_data(&ix_data(&ISSUER, &MSG, 0), &ISSUER, &MSG).is_err());
        let d = ix_data(&ISSUER, &MSG, u16::MAX);
        assert!(check_ed25519_data(&d[..d.len() - 1], &ISSUER, &MSG).is_err());
        let mut two = d.clone();
        two[0] = 2;
        assert!(check_ed25519_data(&two, &ISSUER, &MSG).is_err());
    }
}
