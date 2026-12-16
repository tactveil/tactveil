// Baseline measurements. Run: node scripts/bench.mjs  (API section needs `pnpm dev` and BENCH_PK=pk_... of a project allowing http://localhost:3000)
import { generateKeyPairSync, sign, verify, encapsulate, decapsulate } from "node:crypto";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { Identity, Group, generateProof, verifyProof } from "@semaphore-protocol/core";

const stats = (xs) => { xs.sort((a, b) => a - b); const q = (p) => xs[Math.floor(p * (xs.length - 1))].toFixed(3); return { n: xs.length, p50_ms: q(0.5), p95_ms: q(0.95) }; };
async function time(n, fn) { const xs = []; for (let i = 0; i < n; i++) { const t = performance.now(); await fn(i); xs.push(performance.now() - t); } return stats(xs); }
const out = {};
const msg = Buffer.alloc(256, 7);

const ed = generateKeyPairSync("ed25519");
const edSig = sign(null, msg, ed.privateKey);
out["Ed25519 sign (OpenSSL)"] = await time(500, () => sign(null, msg, ed.privateKey));
out["Ed25519 verify (OpenSSL)"] = await time(500, () => verify(null, msg, ed.publicKey, edSig));

out["ML-DSA-65 keygen (OpenSSL)"] = await time(100, () => generateKeyPairSync("ml-dsa-65"));
const pq = generateKeyPairSync("ml-dsa-65");
const pqSig = sign(null, msg, pq.privateKey);
out["ML-DSA-65 sign (OpenSSL)"] = await time(300, () => sign(null, msg, pq.privateKey));
out["ML-DSA-65 verify (OpenSSL)"] = await time(300, () => verify(null, msg, pq.publicKey, pqSig));
const nk = ml_dsa65.keygen();
const nSig = ml_dsa65.sign(msg, nk.secretKey);
out["ML-DSA-65 sign (noble, JS)"] = await time(50, () => ml_dsa65.sign(msg, nk.secretKey));
out["ML-DSA-65 verify (noble, JS)"] = await time(50, () => ml_dsa65.verify(nSig, msg, nk.publicKey));

const kem = generateKeyPairSync("ml-kem-768");
const enc = encapsulate(kem.publicKey);
out["ML-KEM-768 encapsulate (OpenSSL)"] = await time(300, () => encapsulate(kem.publicKey));
out["ML-KEM-768 decapsulate (OpenSSL)"] = await time(300, () => decapsulate(kem.privateKey, enc.ciphertext));
const nkem = ml_kem768.keygen();
const nenc = ml_kem768.encapsulate(nkem.publicKey);
out["ML-KEM-768 encapsulate (noble, JS)"] = await time(100, () => ml_kem768.encapsulate(nkem.publicKey));
out["ML-KEM-768 decapsulate (noble, JS)"] = await time(100, () => ml_kem768.decapsulate(nenc.cipherText, nkem.secretKey));

const ids = Array.from({ length: 64 }, () => new Identity());
const group = new Group(ids.map((i) => i.commitment));
await generateProof(ids[0], group, 1n, 1n); // warm-up: downloads and caches artifacts
const proofs = [];
out["Semaphore prove, 64 members (Node)"] = await time(10, async (i) => proofs.push(await generateProof(ids[i], group, BigInt(i + 2), 9n)));
out["Semaphore verify (Node)"] = await time(10, (i) => verifyProof(proofs[i]));

if (process.env.BENCH_PK) {
  const call = () => fetch("http://localhost:3000/api/v1/client/authentication/options", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost:3000" }, body: JSON.stringify({ publishableKey: process.env.BENCH_PK }) }).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); });
  await call();
  out["API authentication/options, sequential (dev server)"] = await time(50, call);
  const t0 = performance.now();
  await Promise.all(Array.from({ length: 50 }, call));
  out["API 50 concurrent authentication/options (dev server)"] = { total_ms: (performance.now() - t0).toFixed(1) };
}

console.log(JSON.stringify({ node: process.version, openssl: process.versions.openssl, platform: `${process.platform}-${process.arch}`, results: out }, null, 2));
await globalThis.curve_bn128?.terminate();
