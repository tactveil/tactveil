import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction, sendAndConfirmTransaction } from "@solana/web3.js";
import { buildVerifyInstructions, findConfigPda, findNullifierPda, CLUSTER_TAG } from "@tactveil/solana";
import { many } from "@/lib/db";
import { approve, server, signUp, tenant } from "./helpers";

/**
 * Full chain on a real Solana validator: passkey approval → TVA1 → Tactveil /solana/attest
 * (signed with the real issuer Ed25519 key) → ed25519 precompile + verify_and_consume on-chain.
 *
 * Run with scripts/test-localnet.sh and a disposable local validator wallet.
 */
const RPC = process.env.TACTVEIL_SOLANA_RPC;
const PROGRAM_ID = process.env.TACTVEIL_SOLANA_PROGRAM_ID ?? "8r79y1XKnW82jo5PoG8khtuMKCiq69Cj3qHJsP3p42SV";
const LOADER = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");

const discriminator = (name: string) => createHash("sha256").update(`global:${name}`).digest().subarray(0, 8);

describe.skipIf(!RPC)("solana verification (localnet)", () => {
  it("verifies a Tactveil-attested authorization on-chain and rejects its replay", async () => {
    const url = new URL(RPC!);
    if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
      throw new Error("Solana integration tests require a local validator");
    }
    const keyfile = process.env.TACTVEIL_TEST_WALLET;
    if (!keyfile) throw new Error("Set TACTVEIL_TEST_WALLET to a disposable localnet keypair");
    const conn = new Connection(RPC!, "confirmed");
    const wallet = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(keyfile, "utf8"))));
    const programId = new PublicKey(PROGRAM_ID);
    const config = findConfigPda(programId);

    // 1. Real Tactveil flow: passkey approval, then issuer attestation.
    const t = await tenant(`sol${Date.now()}`);
    await many(`UPDATE projects SET solana_cluster='localnet', solana_program_id=$2 WHERE id=$1`, [t.id, PROGRAM_ID]);
    const { a } = await signUp(t);
    const recipient = Keypair.generate().publicKey;
    const payload = { amountMinor: "1000", recipient: recipient.toBase58() };
    const token = await approve(t, a, "approve_transaction", payload);
    const att = (await server(t, "solana/attest", { token, action: "approve_transaction", payload, authority: wallet.publicKey.toBase58(), recipient: recipient.toBase58() })).data;
    const issuer = Buffer.from(att.issuerPublicKey, "hex");

    // 2. Point the on-chain config at Tactveil's issuer key (initialize once, else admin set_issuer).
    const exists = await conn.getAccountInfo(config);
    const programData = PublicKey.findProgramAddressSync([programId.toBuffer()], LOADER)[0];
    const setup = exists
      ? new TransactionInstruction({
          programId,
          keys: [{ pubkey: config, isSigner: false, isWritable: true }, { pubkey: wallet.publicKey, isSigner: true, isWritable: false }],
          data: Buffer.concat([discriminator("set_issuer"), issuer]),
        })
      : new TransactionInstruction({
          programId,
          keys: [
            { pubkey: config, isSigner: false, isWritable: true },
            { pubkey: wallet.publicKey, isSigner: true, isWritable: true },
            { pubkey: programId, isSigner: false, isWritable: false },
            { pubkey: programData, isSigner: false, isWritable: false },
            { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
          ],
          data: Buffer.concat([discriminator("initialize"), issuer, Buffer.from([CLUSTER_TAG.localnet])]),
        });
    await sendAndConfirmTransaction(conn, new Transaction().add(setup), [wallet]);

    // 3. Submit the attestation exactly as an integrating dApp would.
    const ixs = buildVerifyInstructions({
      programId, clusterTag: att.clusterTag, actionDigest: att.actionDigest, authority: wallet.publicKey, recipient,
      nonce: att.nonce, expiresAt: att.expiresAt, issuerPublicKey: issuer, signature: Buffer.from(att.signature, "hex"),
    });
    const sig = await sendAndConfirmTransaction(conn, new Transaction().add(...ixs), [wallet]);
    const tx = await conn.getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    expect(tx?.meta?.err).toBeNull();
    expect(await conn.getAccountInfo(findNullifierPda(programId, att.nonce))).not.toBeNull();
    console.log(JSON.stringify({ signature: sig, program: PROGRAM_ID, computeUnits: tx?.meta?.computeUnitsConsumed }));

    // 4. Replaying the same attestation fails (nullifier account already exists).
    await expect(sendAndConfirmTransaction(conn, new Transaction().add(...ixs), [wallet])).rejects.toThrow();
  });
});
