// Developer sign-up and sign-in, including the ways they go wrong. Needs a running Tactveil (pnpm dev).
import { chromium } from "playwright";
import assert from "node:assert/strict";

const API = process.env.TACTVEIL_API_URL ?? "http://localhost:3000";
const browser = await chromium.launch();
let failures = 0;

async function session({ userAgent, authenticator = {} } = {}) {
  const context = await browser.newContext(userAgent ? { userAgent } : {});
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, ...authenticator },
  });
  return { context, page, cdp, authenticatorId };
}

async function step(name, fn) {
  try {
    await fn();
    console.log(`PASS  ${name}`);
  } catch (e) {
    failures++;
    console.log(`FAIL  ${name}\n      ${e.message.split("\n")[0]}`);
  }
}

async function signUp(page, label) {
  await page.goto(`${API}/signup`);
  await page.getByLabel("Your name or team").fill(`${label} ${Date.now()}`);
  await page.getByRole("button", { name: "Create account with a passkey" }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
}

async function signOut(page) {
  await page.getByRole("button", { name: /Sign out/ }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/dashboard"), { timeout: 15_000 });
}

await step("sign in on a device with no passkey explains what to do and links to sign-up", async () => {
  const { context, page } = await session();
  await page.goto(`${API}/login`);
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await page.getByText(/create one first/).waitFor({ timeout: 30_000 });
  assert.ok(await page.getByRole("alert").getByRole("link", { name: "Create an account" }).isVisible());
  await context.close();
});

await step("sign up, sign out, sign in again with the same passkey", async () => {
  const { context, page } = await session();
  await signUp(page, "Auth flow");
  await signOut(page);
  await page.goto(`${API}/login`);
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  await context.close();
});

await step("sign-in returns to the dashboard page that was asked for", async () => {
  const { context, page } = await session();
  await signUp(page, "Next");
  await signOut(page);
  await page.goto(`${API}/dashboard`);
  await page.waitForURL(/\/login\?next=%2Fdashboard/);
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await page.waitForURL((u) => u.pathname === "/dashboard", { timeout: 30_000 });
  await context.close();
});

await step("a passkey that belongs to no dashboard account is explained, not a dead end", async () => {
  const { context, page, cdp, authenticatorId } = await session();
  // A playground passkey lives on the same domain but is not a developer account.
  await page.goto(`${API}/playground`);
  await page.getByRole("button", { name: "Create a temporary passkey" }).click();
  await page.getByText("Signed in. The backend").waitFor({ timeout: 30_000 });
  await page.goto(`${API}/login`);
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await page.getByText(/isn't linked to a Tactveil account/).waitFor({ timeout: 30_000 });
  assert.ok(await page.getByRole("alert").getByRole("link", { name: "Create an account" }).isVisible());
  const { credentials } = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
  assert.equal(credentials.length, 1, "dashboard sign-in must preserve the playground passkey");
  await page.goto(`${API}/playground`);
  await page.getByRole("button", { name: "Sign in with it" }).click();
  await page.getByText("Signed in. The backend").waitFor({ timeout: 30_000 });
  await context.close();
});

await step("a failed sign-up says the passkey wasn't created and can be retried", async () => {
  const { context, page, cdp, authenticatorId } = await session({ authenticator: { isUserVerified: false } });
  await page.goto(`${API}/signup`);
  await page.getByLabel("Your name or team").fill(`Retry ${Date.now()}`);
  await page.getByRole("button", { name: "Create account with a passkey" }).click();
  await page.getByText(/wasn't created/).waitFor({ timeout: 30_000 });
  await cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: true });
  await page.getByRole("button", { name: "Create account with a passkey" }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  await context.close();
});

await step("an in-app browser (Telegram) is told to open the page in a real browser", async () => {
  const { context, page } = await session({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Telegram-iOS/11.0" });
  for (const path of ["/signup", "/login"]) {
    await page.goto(`${API}${path}`);
    await page.getByText("This app's built-in browser can't use passkeys.").waitFor({ timeout: 15_000 });
  }
  await context.close();
});

await browser.close();
console.log(failures ? `\n${failures} failed` : "\nall auth flows passed");
process.exit(failures ? 1 : 0);
