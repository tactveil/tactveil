// Example integrating backend. No framework: node:http + @tactveil/server.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TactveilServer, TactveilApiError, TokenError } from "@tactveil/server";

const dir = path.dirname(fileURLToPath(import.meta.url));
const { TACTVEIL_API_URL = "http://localhost:3000", TACTVEIL_PUBLISHABLE_KEY, TACTVEIL_SECRET_KEY, PORT = "4000" } = process.env;
const ORIGIN = process.env.APP_ORIGIN ?? `http://localhost:${PORT}`;
if (!TACTVEIL_PUBLISHABLE_KEY || !TACTVEIL_SECRET_KEY) {
  console.error("Set TACTVEIL_PUBLISHABLE_KEY and TACTVEIL_SECRET_KEY (see .env.example).");
  process.exit(1);
}

const tv = new TactveilServer({ secretKey: TACTVEIL_SECRET_KEY, baseUrl: TACTVEIL_API_URL });
const sdkDist = path.join(dir, "node_modules", "@tactveil", "sdk", "dist");
const balances = new Map(); // subject -> minor units, in-memory demo ledger

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(body));
};
const readJson = async (req) => {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 64_000) throw new Error("body too large");
  }
  return JSON.parse(raw || "{}");
};
const sessionOf = async (req) => {
  const token = /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie ?? "")?.[1];
  return token ? tv.verifySession(token) : null;
};

const routes = {
  "POST /api/session": async (req, res) => {
    const { code } = await readJson(req);
    const { subject, session, credential, device } = await tv.exchangeCode(code);
    if (!balances.has(subject)) balances.set(subject, 1_000_000_000n);
    send(res, 200, { subject, credentialAlg: credential.alg, device }, {
      "set-cookie": `session=${session.token}; HttpOnly; SameSite=Lax; Path=/;${ORIGIN.startsWith("https://") ? " Secure;" : ""} Expires=${new Date(session.expiresAt).toUTCString()}`,
    });
  },
  "GET /api/me": async (req, res) => {
    const s = await sessionOf(req);
    if (!s) return send(res, 401, { error: "not signed in" });
    send(res, 200, { subject: s.subject, balanceMinor: String(balances.get(s.subject) ?? 0n) });
  },
  "POST /api/withdraw": async (req, res) => {
    const s = await sessionOf(req);
    if (!s) return send(res, 401, { error: "not signed in" });
    const { authorization, payload } = await readJson(req);
    // Verify against the payload WE are about to execute, then burn it.
    const claims = await tv.verifyAuthorization(authorization, { action: "withdraw", payload, subject: s.subject });
    const amount = BigInt(payload.amountMinor);
    const balance = balances.get(s.subject) ?? 0n;
    if (amount <= 0n || amount > balance) return send(res, 400, { error: "invalid amount" });
    balances.set(s.subject, balance - amount);
    send(res, 200, { ok: true, balanceMinor: String(balance - amount), approvedWith: claims.cred_alg });
  },
  "POST /api/vote": async (req, res) => {
    const body = await readJson(req);
    // The backend pins the scope: one vote per member on proposal 42.
    const r = await tv.verifyPrivateProof(body, { scope: "proposal-42" });
    send(res, 200, { ok: true, nullifier: r.nullifier, rootVersion: r.rootVersion });
  },
  "POST /api/logout": async (req, res) => {
    const token = /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie ?? "")?.[1];
    if (token) await tv.revokeSession(token);
    send(res, 200, { ok: true }, { "set-cookie": "session=; HttpOnly; Path=/; Max-Age=0" });
  },
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    const route = routes[`${req.method} ${url.pathname}`];
    if (route) {
      if (req.method === "POST" && req.headers.origin !== ORIGIN) return send(res, 403, { error: "bad origin" });
      return await route(req, res);
    }
    if (url.pathname.startsWith("/sdk/")) {
      const file = path.join(sdkDist, path.normalize(url.pathname.slice(5)).replace(/^(\.\.[/\\])+/, ""));
      if (!file.startsWith(sdkDist)) return send(res, 404, { error: "not found" });
      res.writeHead(200, { "content-type": "text/javascript" });
      return res.end(await readFile(file));
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const nonce = randomBytes(16).toString("base64");
      const html = (await readFile(path.join(dir, "public", "index.html"), "utf8"))
        .replaceAll("__PK__", TACTVEIL_PUBLISHABLE_KEY)
        .replaceAll("__API__", TACTVEIL_API_URL)
        .replaceAll("__NONCE__", nonce);
      res.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "content-security-policy": `default-src 'self'; script-src 'self' 'nonce-${nonce}' 'wasm-unsafe-eval'; connect-src 'self' ${TACTVEIL_API_URL} https://snark-artifacts.pse.dev; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:`,
      });
      return res.end(html);
    }
    send(res, 404, { error: "not found" });
  } catch (e) {
    const status = e instanceof TactveilApiError ? (e.status >= 500 ? 502 : e.status) : e instanceof TokenError ? 401 : 400;
    send(res, status, { error: e.message, code: e.code });
  }
});
server.listen(Number(PORT), () => console.log(`Example app on ${ORIGIN}`));
