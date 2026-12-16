// End-to-end acceptance run (criteria 1-13, 19 in BUILD_STATUS.md).
// Prereq: `pnpm dev` running on :3000. Starts the example app itself on :4100.
// Uses Chromium's CDP virtual authenticator: this validates protocol handling, not real-device compatibility.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API = process.env.TACTVEIL_API_URL ?? "http://localhost:3000";
const EXAMPLE_PORT = 4100;
// Own RP ID (example.localhost) so its passkeys are separate from the dashboard's (localhost).
const EXAMPLE = `http://example.localhost:${EXAMPLE_PORT}`;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const results = [];
const check = (name, fn) => fn().then(
  () => { results.push(["PASS", name]); console.log(`PASS  ${name}`); },
  (e) => { results.push(["FAIL", name]); console.log(`FAIL  ${name}\n      ${e.message}`); throw e; },
);

const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
const cdp = await page.context().newCDPSession(page);
await cdp.send("WebAuthn.enable");
await cdp.send("WebAuthn.addVirtualAuthenticator", {
  options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
});

let example;
try {
  let keys;
  await check("1. developer signs up with a passkey and creates a project", async () => {
    await page.goto(`${API}/signup`);
    await page.getByLabel("Your name or team").fill(`E2E ${Date.now()}`);
    await page.getByRole("button", { name: "Create account with a passkey" }).click();
    await page.waitForURL("**/dashboard");
    await page.getByLabel("Name", { exact: true }).fill("E2E example");
    await page.getByLabel("Authorized origins").fill(EXAMPLE);
    await page.getByRole("button", { name: "Create project" }).click();
    await page.getByText("Project created").waitFor();
    const [pk, sk] = await page.locator("code").allInnerTexts();
    assert.match(pk, /^pk_test_/);
    assert.match(sk, /^sk_test_/);
    keys = { pk, sk };
  });

  await check("2. developer configures the domain and enables private authorization", async () => {
    await page.getByRole("link", { name: "Continue to integration steps" }).click();
    await page.waitForURL("**tab=integrate");
    await page.goto(page.url().replace("tab=integrate", "tab=security"));
    await page.getByLabel("Private (zero-knowledge) authorization").check();
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.getByText("Saved").waitFor();
  });

  await check("3-4. a separate example app starts with valid credentials", async () => {
    example = spawn(process.execPath, ["server.mjs"], {
      cwd: path.join(root, "examples/vanilla-js"),
      env: { ...process.env, TACTVEIL_API_URL: API, TACTVEIL_PUBLISHABLE_KEY: keys.pk, TACTVEIL_SECRET_KEY: keys.sk, PORT: String(EXAMPLE_PORT), APP_ORIGIN: EXAMPLE },
      stdio: "inherit",
    });
    for (let i = 0; i < 50; i++) {
      if (await fetch(EXAMPLE).then((r) => r.ok, () => false)) return;
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error("example app did not start");
  });

  await page.goto(EXAMPLE);
  const press = async (name, label) => {
    const before = await page.locator("#log").innerText();
    await page.getByRole("button", { name }).click();
    await page.waitForFunction((b) => document.getElementById("log").textContent !== b, before, { timeout: 90_000 });
    const text = await page.locator("#log").innerText();
    return text.slice(0, text.length - before.length);
  };

  await check("5-7. user registers a passkey, authenticates, backend creates a session", async () => {
    assert.match(await press("Create account"), /^signed up\n/);
    assert.match(await press("Sign in"), /^signed in\n/);
    const me = await page.evaluate(() => fetch("/api/me").then((r) => r.json()));
    assert.match(me.subject, /^usr_/);
  });

  await check("8. user approves a specific withdrawal and the backend executes it", async () => {
    const out = await press("Approve and withdraw");
    assert.match(out, /^withdrawal\n[\s\S]*"ok": true/);
  });

  await check("9a. a replayed authorization is rejected", async () => {
    assert.match(await press("Replay last approval"), /^replay failed\n.*already used/);
  });

  await check("9b. a modified payload is rejected", async () => {
    const r = await page.evaluate(async (api) => {
      const { Tactveil } = await import("/sdk/index.js");
      const auth = new Tactveil(document.documentElement.innerHTML.match(/pk_test_[A-Za-z0-9_-]+/)[0], { apiUrl: api });
      const payload = { amountMinor: "1000", asset: "USDC", destination: "7Yb9TestDestination" };
      const { authorization } = await auth.authorize({ action: "withdraw", payload });
      const res = await fetch("/api/withdraw", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ authorization, payload: { ...payload, destination: "attacker" } }) });
      return { status: res.status, body: await res.json() };
    }, API);
    assert.equal(r.status, 401);
    assert.match(r.body.error, /does not match/);
  });

  await check("10. user enrolls a private credential", async () => {
    assert.match(await press("Enroll private credential"), /^enrolled\n[\s\S]*rootVersion/);
  });

  await check("11-12. a zero-knowledge proof is generated and verified by the backend", async () => {
    assert.match(await press("Vote yes on proposal 42"), /^vote\n[\s\S]*"ok": true[\s\S]*nullifier/);
  });

  await check("13a. a reused nullifier (second vote, same scope) is rejected", async () => {
    assert.match(await press("Vote yes on proposal 42"), /^vote failed\n.*already authorized within this scope/);
  });

  await check("13b. a revoked credential can no longer prove membership", async () => {
    const { TactveilServer } = await import(path.join(root, "packages/server/src/index.ts"));
    const tv = new TactveilServer({ secretKey: keys.sk, baseUrl: API });
    const me = await page.evaluate(() => fetch("/api/me").then((r) => r.json()));
    const r = await tv.revokePrivate(me.subject);
    assert.ok(r.revoked >= 1);
    assert.match(await press("Vote yes on proposal 42"), /^vote failed\n.*(no longer\) in the group|not \(or no longer\))/);
  });

  await check("19. dashboard shows the project's real activity", async () => {
    await page.goto(`${API}/dashboard`);
    await page.getByRole("link", { name: "E2E example" }).first().click();
    await page.waitForURL("**/dashboard/prj_*");
    const text = await page.locator("main").innerText();
    assert.match(text, /authorization\.consume/);
    assert.match(text, /private\.verify/);
  });
} finally {
  example?.kill();
  await browser.close();
  const failed = results.filter(([s]) => s === "FAIL").length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
