"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { developerLoginOptions, developerLoginVerify, developerSignupOptions, developerSignupVerify } from "@/app/actions";
import { Button, ErrorNote, Field, inputClass } from "../ui";

const ceremonyMessage = (e: unknown) =>
  (e as Error)?.name === "NotAllowedError" ? "The passkey prompt was closed or timed out. Try again." : (e as Error)?.message ?? "Passkey request failed.";

export function DeveloperAuth({ mode, next = "/dashboard" }: { mode: "login" | "signup"; next?: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "signup") {
        const o = await developerSignupOptions(name);
        if (!o.ok) throw new Error(o.error);
        const response = await startRegistration({ optionsJSON: o.data.options });
        const v = await developerSignupVerify(o.data.challengeId, response);
        if (!v.ok) throw new Error(v.error);
      } else {
        const o = await developerLoginOptions();
        if (!o.ok) throw new Error(o.error);
        const response = await startAuthentication({ optionsJSON: o.data.options });
        const v = await developerLoginVerify(o.data.challengeId, response);
        if (!v.ok) throw new Error(v.error);
      }
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(ceremonyMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      {mode === "signup" && (
        <Field label="Your name or team" hint="Shown in your passkey manager. No email or password needed.">
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required maxLength={64} autoComplete="name" />
        </Field>
      )}
      <Button type="submit" variant="primary" busy={busy} className="w-full !rounded-full !py-2.5">
        {mode === "signup" ? "Create account with a passkey" : "Sign in with a passkey"}
      </Button>
      <ErrorNote error={error} />
      <p className="text-sm text-slate">
        {mode === "signup" ? (
          <>Already have an account? <Link className="text-lavender underline underline-offset-4" href="/login">Sign in</Link></>
        ) : (
          <>New to Tactveil? <Link className="text-lavender underline underline-offset-4" href="/signup">Create an account</Link></>
        )}
      </p>
    </form>
  );
}
