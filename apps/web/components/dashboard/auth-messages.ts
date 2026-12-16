/**
 * What the sign-in and sign-up pages tell people when a passkey ceremony does not complete.
 * Kept free of browser APIs so every case is unit-tested.
 */
export type AuthMode = "login" | "signup";

export interface AuthNotice {
  text: string;
  /** Show a "Create an account" link (signing in without an account). */
  suggestSignup?: boolean;
  /** Show a "Sign in" link (creating an account that probably exists). */
  suggestLogin?: boolean;
}

/** Apps whose built-in browsers cannot complete passkey ceremonies reliably. */
const IN_APP_BROWSER = /\b(Telegram|Instagram|FBAN|FBAV|FB_IAB|Line\/|Twitter|TikTok|musical_ly|Snapchat|LinkedInApp|Discord)\b|; wv\)/i;

export function isInAppBrowser(userAgent: string): boolean {
  return IN_APP_BROWSER.test(userAgent);
}

/** Errors thrown by the browser's WebAuthn API (DOMException names). */
export function ceremonyNotice(mode: AuthMode, error: unknown): AuthNotice {
  const name = (error as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "AbortError") {
    return mode === "login"
      ? {
          text: "No passkey was used. If you haven't created a Tactveil account on this device, create one first. If your passkey is on your phone, choose \"Use a phone or tablet\" and scan the code.",
          suggestSignup: true,
        }
      : { text: "The passkey wasn't created: the prompt was closed or timed out. Press the button again when you're ready." };
  }
  if (name === "InvalidStateError") {
    return { text: "This device already holds a passkey for this account. Sign in instead.", suggestLogin: true };
  }
  if (name === "SecurityError") {
    return { text: "Passkeys only work on tactveil.com over HTTPS. Open the page from its normal address and try again." };
  }
  if (name === "NotSupportedError") {
    return { text: "This browser or device can't create that kind of passkey. Try an up-to-date Chrome, Safari, Edge or Firefox, or use your phone." };
  }
  return { text: (error as Error)?.message || "The passkey request failed. Try again." };
}

/** Errors returned by the server actions, by ApiError code. */
export function serverNotice(code: string | undefined, message: string): AuthNotice {
  if (code === "credential_unknown") {
    return {
      text: "That passkey isn't linked to a Tactveil account (it may belong to an account that was deleted). Create a new account, and you can remove the old passkey from your password manager.",
      suggestSignup: true,
    };
  }
  if (code === "challenge_expired" || code === "challenge_invalid") {
    return { text: "That request expired. Press the button again." };
  }
  if (code === "assertion_rejected" || code === "registration_rejected") {
    return { text: `The passkey response couldn't be verified (${message}). Try again; if it keeps failing, use another browser or device.` };
  }
  return { text: message };
}
