#!/usr/bin/env node
/**
 * Deploy the Tactveil verifier program and point it at a live Tactveil deployment's issuer key.
 *
 *   node scripts/solana-mainnet.mjs deploy
 *   node scripts/solana-mainnet.mjs init --origin https://tactveil.com
 *
 * Environment: SOLANA_RPC (default mainnet-beta), SOLANA_CLUSTER (mainnet-beta | devnet | localnet),
 * DEPLOYER_KEYPAIR (default ~/.config/solana/tactveil-mainnet-deployer.json).
 * The issuer key is taken from the live /api/v1/keys manifest only after its SLH-DSA signature verifies.
 */
import { execFileSync } from "node:child_process";
import { createHash, createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction, sendAndConfirmTransaction } from "@solana/web3.js";

const ROOT = path.resolve(import.meta.dirname, "../../../programs/tactveil-authorization");
const PROGRAM_SO = path.join(ROOT, "target/deploy/tactveil_authorization.so");
const PROGRAM_KEYPAIR = path.join(ROOT, "target/deploy/tactveil_authorization-keypair.json");
const CLUSTER = process.env.SOLANA_CLUSTER ?? "mainnet-beta";
const CLUSTER_TAG = { localnet: 0, devnet: 1, "mainnet-beta": 2 }[CLUSTER];
const RPC = process.env.SOLANA_RPC ?? "https://api.mainnet-beta.solana.com";
const KEYPAIR = process.env.DEPLOYER_KEYPAIR ?? path.join(homedir(), ".config/solana/tactveil-mainnet-deployer.json");
const LOADER = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");
// Reserve exactly the program size: cheapest rent. A larger upgrade later runs `solana program extend` first.
const MAX_LEN_FACTOR = 1;
// Peak need: program data rent + an equal temporary buffer (refunded when the deploy completes) + fees.
const MIN_DEPLOY_LAMPORTS = 1.1e9;
const PRIORITY_MICRO_LAMPORTS = "5000";

if (CLUSTER_TAG === undefined) throw new Error(`SOLANA_CLUSTER must be mainnet-beta, devnet or localnet, not ${CLUSTER}`);

const loadKeypair = (file) => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file, "utf8"))));
const discriminator = (name) => createHash("sha256").update(`global:${name}`).digest().subarray(0, 8);
const canon = (v) =>
  Array.isArray(v)
    ? `[${v.map(canon).join(",")}]`
    : v && typeof v === "object"
      ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(",")}}`
      : JSON.stringify(v);

async function deploy() {
  const payer = loadKeypair(KEYPAIR);
  const conn = new Connection(RPC, "confirmed");
  const balance = await conn.getBalance(payer.publicKey);
  console.log(`deployer ${payer.publicKey.toBase58()} holds ${balance / 1e9} SOL on ${CLUSTER}`);
  if (CLUSTER !== "localnet" && balance < MIN_DEPLOY_LAMPORTS) throw new Error(`fund the deployer with at least ${MIN_DEPLOY_LAMPORTS / 1e9} SOL first`);
  const size = readFileSync(PROGRAM_SO).length;
  execFileSync(
    "solana",
    ["program", "deploy", "--url", RPC, "--keypair", KEYPAIR, "--program-id", PROGRAM_KEYPAIR, "--max-len", String(size * MAX_LEN_FACTOR), "--with-compute-unit-price", PRIORITY_MICRO_LAMPORTS, PROGRAM_SO],
    { stdio: "inherit" },
  );
  execFileSync("solana", ["program", "show", "--url", RPC, loadKeypair(PROGRAM_KEYPAIR).publicKey.toBase58()], { stdio: "inherit" });
}

async function liveIssuerKey(origin) {
  const res = await fetch(new URL("/api/v1/keys", origin));
  if (!res.ok) throw new Error(`${origin}/api/v1/keys answered HTTP ${res.status}`);
  const { data } = await res.json();
  const anchor = createPublicKey({ key: Buffer.from(data.anchor.spki, "base64url"), format: "der", type: "spki" });
  const message = Buffer.from("tactveil/key-manifest/v1\n" + canon(data.keys));
  if (!verify(null, message, anchor, Buffer.from(data.manifestSignature, "base64url"))) throw new Error("key manifest signature does not verify; refusing to use its keys");
  const active = data.keys.filter((k) => k.alg === "Ed25519" && k.status === "active");
  if (active.length !== 1) throw new Error(`expected one active Ed25519 issuer key, found ${active.length}`);
  const spki = Buffer.from(active[0].spki, "base64url");
  return { kid: active[0].kid, raw: spki.subarray(spki.length - 32) };
}

async function init(origin) {
  if (!origin) throw new Error("pass --origin https://your-tactveil-deployment");
  const payer = loadKeypair(KEYPAIR);
  const programId = loadKeypair(PROGRAM_KEYPAIR).publicKey;
  const conn = new Connection(RPC, "confirmed");
  const issuer = await liveIssuerKey(origin);
  console.log(`issuer ${issuer.kid} (${issuer.raw.toString("hex")}) from a verified manifest at ${origin}`);
  const config = PublicKey.findProgramAddressSync([Buffer.from("config")], programId)[0];
  const exists = await conn.getAccountInfo(config);
  const ix = exists
    ? new TransactionInstruction({
        programId,
        keys: [{ pubkey: config, isSigner: false, isWritable: true }, { pubkey: payer.publicKey, isSigner: true, isWritable: false }],
        data: Buffer.concat([discriminator("set_issuer"), issuer.raw]),
      })
    : new TransactionInstruction({
        programId,
        keys: [
          { pubkey: config, isSigner: false, isWritable: true },
          { pubkey: payer.publicKey, isSigner: true, isWritable: true },
          { pubkey: programId, isSigner: false, isWritable: false },
          { pubkey: PublicKey.findProgramAddressSync([programId.toBuffer()], LOADER)[0], isSigner: false, isWritable: false },
          { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        ],
        data: Buffer.concat([discriminator("initialize"), issuer.raw, Buffer.from([CLUSTER_TAG])]),
      });
  const sig = await sendAndConfirmTransaction(conn, new Transaction().add(ix), [payer]);
  console.log(`${exists ? "set_issuer" : "initialize"} confirmed: ${sig}`);
  console.log(`config ${config.toBase58()}, program ${programId.toBase58()}, cluster tag ${CLUSTER_TAG}`);
}

// ---------- auto: wait for funding, deploy, refund the rest to whoever funded the wallet ----------

const POLL_MS = 15_000;
const WAIT_LIMIT_MS = 48 * 3600_000;
const DEPLOY_ATTEMPTS = 3;
// Kept on the deployer for `init` and later `set_issuer` (config rent ~0.0013 SOL plus fees).
const KEEP_LAMPORTS = 10_000_000;
const TRANSFER_FEE_LAMPORTS = 5_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sol = (l) => (l / 1e9).toFixed(6);

/** The wallet that sent the most SOL to the deployer in its recent history. */
async function findFunder(conn, deployer) {
  const sigs = await conn.getSignaturesForAddress(deployer, { limit: 25 });
  const totals = new Map();
  for (const { signature, err } of sigs) {
    if (err) continue;
    const tx = await conn.getParsedTransaction(signature, { maxSupportedTransactionVersion: 0 });
    for (const ix of tx?.transaction.message.instructions ?? []) {
      const info = ix.parsed?.info;
      if (ix.program === "system" && ix.parsed?.type === "transfer" && info.destination === deployer.toBase58() && info.source !== deployer.toBase58()) {
        totals.set(info.source, (totals.get(info.source) ?? 0) + info.lamports);
      }
    }
  }
  const [source] = [...totals.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
  return source ? new PublicKey(source) : null;
}

/** Public RPCs drop requests; retry reads a few times before giving up. */
async function withRetry(fn, attempts = 5) {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= attempts) throw e;
      await sleep(2_000 * i);
    }
  }
}

async function programLive(conn, programId) {
  const info = await withRetry(() => conn.getAccountInfo(programId));
  return Boolean(info?.executable);
}

async function auto() {
  const payer = loadKeypair(KEYPAIR);
  const programId = loadKeypair(PROGRAM_KEYPAIR).publicKey;
  const conn = new Connection(RPC, "confirmed");
  console.log(`[auto] waiting for ${sol(MIN_DEPLOY_LAMPORTS)} SOL at ${payer.publicKey.toBase58()} on ${CLUSTER}`);

  const deadline = Date.now() + WAIT_LIMIT_MS;
  let balance = await conn.getBalance(payer.publicKey);
  while (balance < MIN_DEPLOY_LAMPORTS) {
    if (Date.now() > deadline) throw new Error("[auto] no funding within 48 hours; stopped");
    await sleep(POLL_MS);
    balance = await withRetry(() => conn.getBalance(payer.publicKey));
  }
  // Refund target: REFUND_TO if set, else the wallet that funded the deployer.
  const refundTo = process.env.REFUND_TO ? new PublicKey(process.env.REFUND_TO) : await findFunder(conn, payer.publicKey);
  if (!refundTo) throw new Error("[auto] funded, but the sender could not be identified; set REFUND_TO and rerun");
  console.log(`[auto] funded: ${sol(balance)} SOL; leftovers will return to ${refundTo.toBase58()}`);

  for (let attempt = 1; !(await programLive(conn, programId)); attempt++) {
    if (attempt > DEPLOY_ATTEMPTS) throw new Error("[auto] deploy failed 3 times; funds are still in the deployer, nothing refunded");
    try {
      await deploy();
    } catch (e) {
      console.error(`[auto] deploy attempt ${attempt} failed: ${e.message}`);
      // A failed upload leaves a buffer account holding rent; closing it returns that SOL to the deployer.
      execFileSync("solana", ["program", "close", "--buffers", "--url", RPC, "--keypair", KEYPAIR], { stdio: "inherit" });
    }
  }
  console.log(`[auto] program ${programId.toBase58()} is live and executable`);

  const after = await conn.getBalance(payer.publicKey);
  const refund = after - KEEP_LAMPORTS - TRANSFER_FEE_LAMPORTS;
  if (refund <= 0) {
    console.log(`[auto] nothing to refund (balance ${sol(after)} SOL)`);
    return;
  }
  const sig = await sendAndConfirmTransaction(conn, new Transaction().add(SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: refundTo, lamports: refund })), [payer]);
  console.log(`[auto] refunded ${sol(refund)} SOL to ${refundTo.toBase58()}: ${sig}`);
  console.log(`[auto] kept ${sol(await conn.getBalance(payer.publicKey))} SOL for init. Spent on rent and fees: ${sol(balance - refund - (await conn.getBalance(payer.publicKey)))} SOL`);
}

const [command, flag, value] = process.argv.slice(2);
if (command === "deploy") await deploy();
else if (command === "init") await init(flag === "--origin" ? value : undefined);
else if (command === "auto") await auto();
else {
  console.error("usage: solana-mainnet.mjs deploy | auto | init --origin <url>");
  process.exit(1);
}
