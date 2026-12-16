"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  browserSupportsWebAuthn,
  browserSupportsWebAuthnAutofill,
  platformAuthenticatorIsAvailable,
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import { developerLoginOptions, developerLoginVerify, developerSignupOptions, developerSignupVerify, type Result } from "@/app/actions";
import { Button, Field, inputClass } from "../ui";
import { ceremonyNotice, isInAppBrowser, serverNotice, type AuthMode, type AuthNotice } from "./auth-messages";

type Support = "ok" | "in-app" | "unsupported";
const noSubscribe = () => () => {};
const clientSupport = (): Support =>
  isInAppBrowser(navigator.userAgent) ? "in-app" : browserSupportsWebAuthn() ? "ok" : "unsupported";

/** Server-action failures carry the API error code so the page can react to it, not to message text. */
function unwrap<T>(r: Result<T>): T {
  if (r.ok) return r.data;
  throw Object.assign(new Error(r.error), { name: "ServerResult", code: r.code });
}

const isAbort = (e: unknown) => {
  const err = e as { name?: string; code?: string };
  return err?.name === "AbortError" || err?.code === "ERROR_CEREMONY_ABORTED";
};

/** Tells the password manager a passkey no longer has an account (WebAuthn Signal API, where supported). */
async function forgetPasskey(rpId: string, credentialId: string) {
  const api = globalThis.PublicKeyCredential as unknown as { signalUnknownCredential?: (o: { rpId: string; credentialId: string }) => Promise<void> };
  await api?.signalUnknownCredential?.({ rpId, credentialId }).catch(() => {});
}

export function DeveloperAuth({ mode, next = "/dashboard" }: { mode: AuthMode; next?: string }) {
  const router = useRouter();
  const support = useSyncExternalStore(noSubscribe, clientSupport, () => "ok" as Support);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<AuthNotice | null>(null);
  const [autofill, setAutofill] = useState(false);
  const [platform, setPlatform] = useState<boolean | null>(null);
  const last = useRef<{ rpId: string; credentialId: string } | null>(null);

  const report = useCallback(
    (e: unknown) => {
      const err = e as { name?: string; code?: string; message?: string };
      if (err?.name === "ServerResult") {
        if (err.code === "credential_unknown" && last.current) void forgetPasskey(last.current.rpId, last.current.credentialId);
        setNotice(serverNotice(err.code, err.message ?? ""));
      } else {
        setNotice(ceremonyNotice(mode, e));
      }
    },
    [mode],
  );

  const signIn = useCallback(
    async (useBrowserAutofill: boolean) => {
      const o = unwrap(await developerLoginOptions());
      const response = await startAuthentication({ optionsJSON: o.options, useBrowserAutofill });
      last.current = { rpId: o.options.rpId ?? location.hostname, credentialId: response.id };
      unwrap(await developerLoginVerify(o.challengeId, response));
      router.push(next);
      router.refresh();
    },
    [next, router],
  );

  // Sign-in: offer saved passkeys in the browser's autofill, so people without one never see a modal.
  useEffect(() => {
    if (mode !== "login" || support !== "ok") return;
    let live = true;
    void (async () => {
      if (!(await browserSupportsWebAuthnAutofill())) return;
      if (!live) return;
      setAutofill(true);
      try {
        await signIn(true);
      } catch (e) {
        // Autofill is silent by design; only a server answer (for a passkey the person picked) is worth showing.
        if (live && !isAbort(e) && (e as { name?: string })?.name === "ServerResult") report(e);
      }
    })();
    return () => {
      live = false;
    };
  }, [mode, support, signIn, report]);

  // Sign-up: say up front when this device has no built-in authenticator, so the phone/QR prompt is expected.
  useEffect(() => {
    if (mode !== "signup" || support !== "ok") return;
    let live = true;
    void platformAuthenticatorIsAvailable().then((available) => live && setPlatform(available));
    return () => {
      live = false;
    };
  }, [mode, support]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signup") {
        const o = unwrap(await developerSignupOptions(name));
        const response = await startRegistration({ optionsJSON: o.options });
        unwrap(await developerSignupVerify(o.challengeId, response));
        router.push("/dashboard");
        router.refresh();
      } else {
        await signIn(false);
      }
    } catch (err) {
      report(err);
    } finally {
      setBusy(false);
    }
  };

  if (support !== "ok") {
    const here = typeof location === "undefined" ? `https://tactveil.com/${mode}` : location.href;
    return (
      <div role="alert" className="space-y-4 rounded-xl border border-line bg-surface p-5 text-sm">
        <p className="text-ink">{support === "in-app" ? "This app's built-in browser can't use passkeys." : "This browser doesn't support passkeys."}</p>
        <p className="text-silver">Open this page in Safari, Chrome, Edge or Firefox to {mode === "login" ? "sign in" : "create your account"}:</p>
        <p className="break-all font-mono text-xs text-lavender">{here}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {mode === "signup" && (
        <Field label="Your name or team" hint="Shown in your passkey manager. No email or password needed.">
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required maxLength={64} autoComplete="name" />
        </Field>
      )}
      {mode === "login" && autofill && (
        <Field label="Your passkey" hint="Saved Tactveil passkeys on this device appear when you select this field.">
          <input className={inputClass} name="username" autoComplete="username webauthn" placeholder="Select a saved passkey" />
        </Field>
      )}
      <Button type="submit" variant="primary" busy={busy} className="w-full !rounded-full !py-2.5">
        {mode === "signup" ? "Create account with a passkey" : "Sign in with a passkey"}
      </Button>
      {mode === "signup" && platform === false && (
        <p className="text-sm text-slate">
          This device has no built-in fingerprint or face unlock, so your browser will offer your phone (scan a QR code) or a security key. Either works.
        </p>
      )}
      {notice && (
        <div role="alert" className="space-y-2 text-sm text-fail">
          <p>{notice.text}</p>
          {notice.suggestSignup && (
            <Link className="inline-block text-lavender underline underline-offset-4" href="/signup">
              Create an account
            </Link>
          )}
          {notice.suggestLogin && (
            <Link className="inline-block text-lavender underline underline-offset-4" href="/login">
              Sign in instead
            </Link>
          )}
        </div>
      )}
      <p className="text-sm text-slate">
        {mode === "signup" ? (
          <>
            Already have an account? <Link className="text-lavender underline underline-offset-4" href="/login">Sign in</Link>
          </>
        ) : (
          <>
            New to Tactveil? <Link className="text-lavender underline underline-offset-4" href="/signup">Create an account</Link>
          </>
        )}
      </p>
    </form>
  );
}
