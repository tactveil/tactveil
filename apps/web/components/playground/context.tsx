"use client";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { Tactveil } from "@tactveil/sdk";

export interface PlaygroundSession {
  subject: string;
  token: string;
  credentialAlg: number;
}

interface Ctx {
  client: Tactveil;
  consentClient: Tactveil;
  session: PlaygroundSession | null;
  setSession: (s: PlaygroundSession | null) => void;
}

const PlaygroundContext = createContext<Ctx | null>(null);

export function PlaygroundProvider({ publishableKey, children }: { publishableKey: string; children: ReactNode }) {
  const [session, setSession] = useState<PlaygroundSession | null>(null);
  const value = useMemo(() => {
    const apiUrl = typeof window === "undefined" ? "" : window.location.origin;
    return {
      client: new Tactveil(publishableKey, { apiUrl }),
      consentClient: new Tactveil(publishableKey, { apiUrl, deviceConsent: true }),
      session,
      setSession,
    };
  }, [publishableKey, session]);
  return <PlaygroundContext.Provider value={value}>{children}</PlaygroundContext.Provider>;
}

export function usePlayground(): Ctx {
  const c = useContext(PlaygroundContext);
  if (!c) throw new Error("usePlayground outside PlaygroundProvider");
  return c;
}

export async function backend<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`/api/playground/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok || json.error) throw Object.assign(new Error(json.error?.message ?? `HTTP ${res.status}`), { code: json.error?.code });
  return json.data as T;
}

export const COSE: Record<number, string> = { [-7]: "ES256 (P-256)", [-8]: "EdDSA (Ed25519)", [-35]: "ES384", [-257]: "RS256", [-48]: "ML-DSA-44", [-49]: "ML-DSA-65", [-50]: "ML-DSA-87" };
export const isPq = (alg: number) => alg <= -48 && alg >= -50;
export const errMsg = (e: unknown) => (e as Error)?.message ?? String(e);
