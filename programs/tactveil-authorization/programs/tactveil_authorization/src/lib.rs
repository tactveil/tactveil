//! Tactveil on-chain authorization consumer.
//!
//! STATUS: Anchor 1.2.2. Unit and validator tests pass (see README).
//!
//! Flow: the Tactveil issuer signs the 193-byte message in `message.rs` with its Ed25519 key.
//! The client puts an Ed25519 precompile instruction carrying (issuer pubkey, signature, message)
//! immediately before `verify_and_consume` in the SAME transaction. The runtime verifies the
//! signature before any program runs; this program then reads that instruction back through the
//! instructions sysvar (introspection) and checks it is about the right key and the right bytes.
//! Doing Ed25519 verification in-program would cost far more compute than the precompile.
//!
//! Atomicity: integrators either place `verify_and_consume` in the same transaction as their own
//! instruction, or CPI into it from their program. Solana transactions are all-or-nothing, so if
//! the integrator's action fails, the nonce is not burned, and vice versa. Note for CPI: the
//! instructions sysvar reports the *top-level* instruction index, so the Ed25519 instruction must
//! directly precede the integrator's top-level instruction that performs the CPI.

use anchor_lang::prelude::*;
use solana_instructions_sysvar as ix_sysvar;
use solana_sdk_ids::ed25519_program;

pub mod ed25519;
pub mod errors;
pub mod message;
pub mod state;

use errors::AuthzError;
use message::AuthorizationMessage;
use state::*;

// Program id from target/deploy/tactveil_authorization-keypair.json (anchor keys sync).
declare_id!("8r79y1XKnW82jo5PoG8khtuMKCiq69Cj3qHJsP3p42SV");

pub const MAX_CLUSTER_TAG: u8 = 2;

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct VerifyArgs {
    pub action_digest: [u8; 32],
    pub nonce: [u8; 32],
    pub expires_at: i64,
}

#[program]
pub mod tactveil_authorization {
    use super::*;

    /// Only the program's upgrade authority can initialize (prevents a front-runner from
    /// claiming admin between deploy and initialize). The payer becomes admin.
    pub fn initialize(ctx: Context<Initialize>, issuer: [u8; 32], cluster_tag: u8) -> Result<()> {
        require!(cluster_tag <= MAX_CLUSTER_TAG, AuthzError::InvalidClusterTag);
        ctx.accounts.config.set_inner(Config {
            admin: ctx.accounts.payer.key(),
            issuer,
            cluster_tag,
            version: 1,
            paused: false,
            bump: ctx.bumps.config,
        });
        Ok(())
    }

    pub fn set_issuer(ctx: Context<AdminOnly>, new_issuer: [u8; 32]) -> Result<()> {
        let config = &mut ctx.accounts.config;
        config.issuer = new_issuer;
        config.version = config.version.saturating_add(1);
        Ok(())
    }

    pub fn set_admin(ctx: Context<AdminOnly>, new_admin: Pubkey) -> Result<()> {
        require_keys_neq!(new_admin, Pubkey::default(), AuthzError::InvalidAdmin);
        ctx.accounts.config.admin = new_admin;
        Ok(())
    }

    pub fn set_paused(ctx: Context<AdminOnly>, paused: bool) -> Result<()> {
        ctx.accounts.config.paused = paused;
        Ok(())
    }

    pub fn verify_and_consume(ctx: Context<VerifyAndConsume>, args: VerifyArgs) -> Result<()> {
        let config = &ctx.accounts.config;
        require!(!config.paused, AuthzError::Paused);
        let now = Clock::get()?.unix_timestamp;
        require!(now <= args.expires_at, AuthzError::Expired);

        // The signature check must be the instruction directly before this one.
        let sysvar = ctx.accounts.instructions.to_account_info();
        let current = ix_sysvar::load_current_index_checked(&sysvar)?;
        require!(current > 0, AuthzError::MissingEd25519Instruction);
        let ed_ix = ix_sysvar::load_instruction_at_checked((current - 1) as usize, &sysvar)?;
        require_keys_eq!(ed_ix.program_id, ed25519_program::ID, AuthzError::NotEd25519Program);

        // Rebuild the message from on-chain facts only: this program id, the config's cluster tag,
        // the actual signer and the actual recipient account. Any substitution changes the bytes.
        let authority = ctx.accounts.authority.key();
        let recipient = ctx.accounts.recipient.key();
        let expected = AuthorizationMessage {
            program_id: ctx.program_id,
            cluster_tag: config.cluster_tag,
            action_digest: &args.action_digest,
            authority: &authority,
            recipient: &recipient,
            nonce: &args.nonce,
            expires_at: args.expires_at,
        }
        .to_bytes();
        ed25519::check_ed25519_data(&ed_ix.data, &config.issuer, &expected)?;

        ctx.accounts.nullifier.set_inner(Nullifier {
            authority,
            consumed_at: now,
            bump: ctx.bumps.nullifier,
        });
        emit!(AuthorizationConsumed {
            authority,
            recipient,
            action_digest: args.action_digest,
            nonce: args.nonce,
            expires_at: args.expires_at,
            consumed_at: now,
            issuer_version: config.version,
        });
        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(init, payer = payer, space = 8 + Config::INIT_SPACE, seeds = [CONFIG_SEED], bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(constraint = program.programdata_address()? == Some(program_data.key()) @ AuthzError::Unauthorized)]
    pub program: Program<'info, crate::program::TactveilAuthorization>,
    #[account(constraint = program_data.upgrade_authority_address == Some(payer.key()) @ AuthzError::Unauthorized)]
    pub program_data: Account<'info, ProgramData>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AdminOnly<'info> {
    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump, has_one = admin @ AuthzError::Unauthorized)]
    pub config: Account<'info, Config>,
    pub admin: Signer<'info>,
}

#[derive(Accounts)]
#[instruction(args: VerifyArgs)]
pub struct VerifyAndConsume<'info> {
    /// PDA with seeds + stored bump: cannot be swapped for an account carrying another issuer.
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,
    /// `init` fails if this nonce was already consumed. Only someone holding a valid issuer
    /// signature for this exact nonce and authority can create it, so it cannot be squatted.
    #[account(
        init,
        payer = authority,
        space = 8 + Nullifier::INIT_SPACE,
        seeds = [NULLIFIER_SEED, args.nonce.as_ref()],
        bump
    )]
    pub nullifier: Account<'info, Nullifier>,
    /// Must sign, and is bound into the message: a stolen signature is useless to anyone else.
    #[account(mut)]
    pub authority: Signer<'info>,
    /// CHECK: never read or written; its key is bound into the signed message, so passing a
    /// different destination makes the message check fail.
    pub recipient: UncheckedAccount<'info>,
    /// CHECK: address-constrained to the instructions sysvar.
    #[account(address = ix_sysvar::ID)]
    pub instructions: UncheckedAccount<'info>,
    pub system_program: Program<'info, System>,
}
