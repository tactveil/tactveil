import { describe, expect, it } from "vitest";
import { ceremonyNotice, isInAppBrowser, serverNotice } from "../components/dashboard/auth-messages";

const dom = (name: string) => Object.assign(new Error(name), { name });

describe("auth notices", () => {
  it("guides someone without a passkey to create an account when sign-in is dismissed", () => {
    const n = ceremonyNotice("login", dom("NotAllowedError"));
    expect(n.suggestSignup).toBe(true);
    expect(n.text).toMatch(/create one first/);
    expect(n.text).toMatch(/phone/);
  });

  it("does not suggest signing up when the sign-up prompt itself was dismissed", () => {
    const n = ceremonyNotice("signup", dom("NotAllowedError"));
    expect(n.suggestSignup).toBeFalsy();
    expect(n.text).toMatch(/wasn't created/);
  });

  it("explains a passkey that belongs to no account and offers sign-up", () => {
    const n = serverNotice("credential_unknown", "this passkey is not registered or has been revoked");
    expect(n.suggestSignup).toBe(true);
    expect(n.text).toMatch(/isn't linked to a Tactveil account/);
  });

  it("asks to retry an expired challenge", () => {
    expect(serverNotice("challenge_expired", "x").text).toMatch(/expired/);
  });

  it("maps the remaining WebAuthn errors to actionable text", () => {
    expect(ceremonyNotice("signup", dom("InvalidStateError")).suggestLogin).toBe(true);
    expect(ceremonyNotice("login", dom("SecurityError")).text).toMatch(/HTTPS/);
    expect(ceremonyNotice("signup", dom("NotSupportedError")).text).toMatch(/phone/);
  });

  it("recognises in-app browsers that cannot complete passkeys", () => {
    expect(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Telegram-iOS/11.0")).toBe(true);
    expect(isInAppBrowser("Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 Instagram 350.0")).toBe(true);
    expect(isInAppBrowser("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36")).toBe(false);
    expect(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1")).toBe(false);
  });
});
