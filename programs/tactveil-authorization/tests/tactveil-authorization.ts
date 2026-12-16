// Localnet integration tests. Run with `anchor test` (starts solana-test-validator).
import { generateKeyPairSync, randomBytes, sign, type KeyObject } from "node:crypto";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import * as anchor from "@anchor-lang/core";
import {
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  CLUSTER_TAG,
  buildAuthorizationMessage,
  buildVerifyInstructions,
  findConfigPda,
  type AuthorizationFields,
} from "../../../packages/solana/src/index.ts";

const BPF_LOADER_UPGRADEABLE_PROGRAM_ID = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");
const provider = anchor.AnchorProvider.env();
anchor.setProvider(provider);
// Load the IDL that `anchor build` generated (explicit, independent of workspace naming).
const idl = JSON.parse(readFileSync(new URL("../target/idl/tactveil_authorization.json", import.meta.url), "utf8"));
const program = new anchor.Program(idl, provider);
const programId = program.programId;
const configPda = findConfigPda(programId);
const programData = PublicKey.findProgramAddressSync([programId.toBuffer()], BPF_LOADER_UPGRADEABLE_PROGRAM_ID)[0];

interface Issuer {
  privateKey: KeyObject;
  raw: Uint8Array;
}

function newIssuer(): Issuer {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const x = publicKey.export({ format: "jwk" }).x ?? "";
  return { privateKey, raw: Uint8Array.from(Buffer.from(x, "base64url")) };
}

const issuer = newIssuer();
const authority = provider.wallet.publicKey;

function fields(overrides: Partial<AuthorizationFields> = {}): AuthorizationFields {
  return {
    programId,
    clusterTag: CLUSTER_TAG.localnet,
    actionDigest: randomBytes(32),
    authority,
    recipient: Keypair.generate().publicKey,
    nonce: randomBytes(32),
    expiresAt: Math.floor(Date.now() / 1000) + 600,
    ...overrides,
  };
}

/** Issuer-signed [ed25519Ix, verifyIx]. `signed` lets a test sign different fields than it submits. */
function instructions(submitted: AuthorizationFields, signer: Issuer = issuer, signed: AuthorizationFields = submitted) {
  const signature = Uint8Array.from(sign(null, buildAuthorizationMessage(signed), signer.privateKey));
  return buildVerifyInstructions({ ...submitted, issuerPublicKey: signer.raw, signature });
}

async function send(ixs: TransactionInstruction[], signers: Keypair[] = []): Promise<string> {
  return provider.sendAndConfirm(new Transaction().add(...ixs), signers);
}

async function expectError(promise: Promise<unknown>, code: string): Promise<void> {
  try {
    await promise;
  } catch (error: unknown) {
    const text = `${String(error)} ${JSON.stringify((error as { logs?: string[] }).logs ?? [])}`;
    assert.ok(text.includes(code), `expected ${code}, got: ${text}`);
    return;
  }
  assert.fail(`expected ${code}, transaction succeeded`);
}

describe("tactveil_authorization", () => {
  before(async () => {
    await program.methods
      .initialize(Array.from(issuer.raw), CLUSTER_TAG.localnet)
      .accountsPartial({ config: configPda, payer: authority, program: programId, programData, systemProgram: SystemProgram.programId })
      .rpc();
  });

  it("consumes a valid authorization (happy path)", async () => {
    await send(instructions(fields()));
  });

  it("rejects replay of the same nonce", async () => {
    const f = fields();
    await send(instructions(f));
    // The nullifier PDA already exists, so `init` fails (system program: account already in use).
    await expectError(send(instructions(f)), "already in use");
  });

  it("rejects an expired authorization", async () => {
    await expectError(send(instructions(fields({ expiresAt: Math.floor(Date.now() / 1000) - 60 }))), "Expired");
  });

  it("rejects a signature by a key other than the configured issuer", async () => {
    await expectError(send(instructions(fields(), newIssuer())), "IssuerMismatch");
  });

  it("rejects an authorization signed for a different recipient", async () => {
    // Attacker keeps the genuine, valid ed25519 instruction but points the program at another recipient.
    const signed = fields();
    const [edIx] = instructions(signed);
    const [, verifyIx] = instructions({ ...signed, recipient: Keypair.generate().publicKey });
    await expectError(send([edIx, verifyIx]), "MessageMismatch");
  });

  it("rejects when no ed25519 instruction precedes it", async () => {
    const [, verifyIx] = instructions(fields());
    await expectError(send([verifyIx]), "MissingEd25519Instruction");
  });

  it("rejects ed25519 offsets that point at another instruction index", async () => {
    const [edIx, verifyIx] = instructions(fields());
    // Index 0 is this same instruction, so the precompile still verifies the signature; only the
    // program's "must be u16::MAX" rule rejects it.
    const data = Buffer.from(edIx.data);
    for (const at of [4, 8, 14]) data.writeUInt16LE(0, at);
    await expectError(send([new TransactionInstruction({ ...edIx, data }), verifyIx]), "InvalidInstructionIndex");
  });

  it("rejects set_issuer from a non-admin", async () => {
    const intruder = Keypair.generate();
    await expectError(
      program.methods
        .setIssuer(Array.from(newIssuer().raw))
        .accountsPartial({ config: configPda, admin: intruder.publicKey })
        .signers([intruder])
        .rpc(),
      "Unauthorized",
    );
  });
});
