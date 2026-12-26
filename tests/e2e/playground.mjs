// Playground smoke test under the production CSP: passkey, approval, ZK proof, ML-DSA, ML-KEM.
import { chromium } from "playwright";
import assert from "node:assert/strict";

const API = process.env.TACTVEIL_API_URL ?? "http://localhost:3000";
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && !/status of 4\d\d/.test(m.text()) && errors.push(m.text()));
const cdp = await page.context().newCDPSession(page);
await cdp.send("WebAuthn.enable");
await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
try {
  await page.goto(`${API}/playground`);
  await page.getByRole("button", { name: "Create a temporary passkey" }).click();
  await page.getByText("Signed in. The backend").waitFor({ timeout: 30_000 });
  await page.getByRole("button", { name: "Approve withdrawal with passkey" }).click();
  await page.getByText("ML-DSA-65: valid").waitFor({ timeout: 30_000 });
  // JellyJelly tip demo: live posts from api.jellyjelly.com, approval works once and only for its exact payload.
  const jelly = page.locator("#jellyjelly");
  await jelly.getByRole("button", { name: "Approve tip with passkey" }).first().click({ timeout: 30_000 });
  await jelly.getByText(/Send the approved tip: accepted/).waitFor({ timeout: 30_000 });
  await jelly.getByRole("button", { name: "Replay it" }).click();
  await jelly.getByText(/Replay it: rejected/).waitFor();
  await jelly.getByRole("button", { name: "Raise the amount" }).click();
  await jelly.getByText(/Raise the amount: rejected/).waitFor();
  // NULL403: the agent's request is approved once with the passkey, then replay and a swapped request are refused.
  const n403 = page.locator("#null403");
  await n403.getByRole("button", { name: "Let the agent ask" }).click();
  await n403.getByRole("button", { name: "Approve with passkey" }).click();
  await n403.getByText(/Answer the agent: passkey approval consumed/).waitFor({ timeout: 30_000 });
  await n403.getByRole("button", { name: "Replay it" }).click();
  await n403.getByText(/Replay it: rejected/).waitFor();
  await n403.getByRole("button", { name: "Swap the branch" }).click();
  await n403.getByText(/Swap the branch: rejected/).waitFor();
  await page.getByRole("button", { name: "Enroll a private credential" }).click();
  await page.getByRole("button", { name: "Generate proof: vote yes" }).waitFor({ state: "attached" });
  await page.waitForFunction(() => ![...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Generate proof"))?.hasAttribute("disabled"), null, { timeout: 30_000 });
  await page.getByRole("button", { name: "Generate proof: vote yes" }).click();
  await page.getByText("Proof system").waitFor({ timeout: 90_000 });
  await page.getByRole("button", { name: "Submit a tampered copy" }).click();
  await page.getByText(/Submit a tampered copy: rejected/).waitFor();
  await page.getByRole("button", { name: "Submit the proof" }).click();
  await page.getByText(/Submit the proof: valid/).waitFor();
  await page.getByRole("button", { name: "Generate key and sign" }).click();
  await page.getByText("Signature valid for this message.").waitFor();
  await page.getByRole("button", { name: "Run encapsulation and decapsulation" }).click();
  await page.getByText("Both sides derived the same shared secret.").waitFor();
  assert.deepEqual(errors, [], `console errors: ${errors.join(" | ")}`);
  console.log("playground: PASS (passkey, hybrid approval, JellyJelly tip, NULL403 agent approval, ZK prove/verify/tamper, ML-DSA, ML-KEM; no CSP errors)");
} finally {
  await browser.close();
}
