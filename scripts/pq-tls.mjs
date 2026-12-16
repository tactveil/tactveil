// Hybrid post-quantum TLS 1.3 demonstration: X25519MLKEM768 vs X25519, negotiated by OpenSSL via Node.
// Prints the negotiated group (from both Node and `openssl s_client`) and handshake timings.
import tls from "node:tls";
import { execFileSync, execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "tactveil-tls-"));
const key = path.join(dir, "key.pem"), cert = path.join(dir, "cert.pem");
execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:P-256", "-nodes", "-keyout", key, "-out", cert, "-days", "1", "-subj", "/CN=localhost"], { stdio: "ignore" });
const N = Number(process.env.N ?? 200);

async function bench(group) {
  const server = tls.createServer({ key: readFileSync(key), cert: readFileSync(cert), ecdhCurve: group, minVersion: "TLSv1.3" }, (s) => s.end());
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const times = [];
  let negotiated = "";
  for (let i = 0; i < N; i++) {
    const t0 = process.hrtime.bigint();
    await new Promise((resolve, reject) => {
      const s = tls.connect({ port, host: "127.0.0.1", ca: readFileSync(cert), servername: "localhost", ecdhCurve: group, minVersion: "TLSv1.3" }, () => {
        times.push(Number(process.hrtime.bigint() - t0) / 1e6);
        negotiated ||= JSON.stringify(s.getEphemeralKeyInfo?.() ?? {});
        s.destroy();
        resolve();
      });
      s.on("error", reject);
    });
  }
  // async: a blocking spawn would freeze this process's TLS server
  const out = await new Promise((resolve) => {
    const c = execFile("openssl", ["s_client", "-connect", `127.0.0.1:${port}`, "-groups", group, "-CAfile", cert, "-servername", "localhost"], { timeout: 10_000 }, (_e, so, se) => resolve(`${so}${se}`));
    c.stdin.end();
  });
  const sClient = out.split("\n").find((l) => /Negotiated TLS1.3 group|Peer Temp Key/i.test(l))?.trim() ?? "(no group line)";
  server.close();
  times.sort((a, b) => a - b);
  const p = (q) => times[Math.floor(q * (times.length - 1))].toFixed(2);
  return { group, handshakes: N, p50_ms: p(0.5), p95_ms: p(0.95), node_ephemeral_key_info: negotiated, openssl_s_client: sClient };
}

try {
  console.log(`Node ${process.version}, OpenSSL ${process.versions.openssl}`);
  for (const g of ["X25519MLKEM768", "X25519"]) console.log(JSON.stringify(await bench(g), null, 2));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
