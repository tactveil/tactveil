"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import * as actions from "@/app/actions";
import type { Result } from "@/app/actions";
import { Button, ErrorNote, Field, inputClass } from "../ui";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = <T,>(fn: () => Promise<Result<T>>, onOk?: (d: T) => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) return setError(r.error);
      onOk?.(r.data);
      router.refresh();
    });
  return { pending, error, run };
}

export function CopyValue({ value, secret }: { value: string; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <code className={`min-w-0 flex-1 truncate rounded border border-line bg-obsidian px-2 py-1.5 font-mono text-xs ${secret ? "text-lavender" : "text-silver"}`}>{value}</code>
      <Button
        variant="ghost"
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

export function SignOutButton() {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      onClick={async () => {
        await actions.developerLogout();
        router.push("/");
        router.refresh();
      }}
    >
      Sign out
    </Button>
  );
}

export function CreateProject() {
  const { pending, error, run } = useAction();
  const [name, setName] = useState("");
  const [env, setEnv] = useState<"test" | "live">("test");
  const [origins, setOrigins] = useState("");
  const [created, setCreated] = useState<{ projectId: string; publishableKey: string; secretKey: string } | null>(null);

  if (created) {
    return (
      <div className="space-y-4 text-sm">
        <p className="text-silver">Project created. Copy the secret key now: it is shown once and stored only as a hash.</p>
        <Field label="Publishable key (browser)"><CopyValue value={created.publishableKey} /></Field>
        <Field label="Secret key (server only)"><CopyValue value={created.secretKey} secret /></Field>
        <a href={`/dashboard/${created.projectId}?tab=integrate`} className="inline-block text-lavender underline underline-offset-4">Continue to integration steps</a>
      </div>
    );
  }
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => actions.createProject({ name, environment: env, origins: origins.split(/[\s,]+/).filter(Boolean) }), setCreated);
      }}
    >
      <Field label="Name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} required maxLength={64} /></Field>
      <Field label="Environment">
        <select className={inputClass} value={env} onChange={(e) => setEnv(e.target.value as "test" | "live")}>
          <option value="test">Test</option>
          <option value="live">Live</option>
        </select>
      </Field>
      <Field label="Authorized origins" hint="Where your sign-in page runs, one per line. Passkeys are bound to this domain.">
        <textarea className={`${inputClass} font-mono text-xs`} rows={3} value={origins} onChange={(e) => setOrigins(e.target.value)} placeholder={"https://yourapp.com\nhttp://localhost:3000"} required />
      </Field>
      <Button type="submit" variant="primary" busy={pending} className="w-full">Create project</Button>
      <ErrorNote error={error} />
    </form>
  );
}

export interface ProjectSettings {
  id: string;
  name: string;
  origins: string[];
  rpId: string;
  pqCredentials: "prefer" | "require";
  authzAlgs: ("Ed25519" | "ML-DSA-65")[];
  authzTtlSeconds: number;
  deviceEnabled: boolean;
  deviceRetentionDays: number;
  privateEnabled: boolean;
  solanaCluster: "localnet" | "devnet" | "mainnet-beta" | null;
  solanaProgramId: string | null;
}

export function SettingsForm({ initial, section }: { initial: ProjectSettings; section: "auth" | "security" | "solana" }) {
  const { pending, error, run } = useAction();
  const [s, setS] = useState(initial);
  const [saved, setSaved] = useState(false);
  const set = <K extends keyof ProjectSettings>(k: K, v: ProjectSettings[K]) => {
    setSaved(false);
    setS((prev) => ({ ...prev, [k]: v }));
  };
  const save = () =>
    run(
      () =>
        actions.updateProject(initial.id, section === "auth"
          ? { name: s.name, origins: s.origins, rpId: s.rpId }
          : section === "security"
            ? { pqCredentials: s.pqCredentials, authzAlgs: s.authzAlgs, authzTtlSeconds: s.authzTtlSeconds, deviceEnabled: s.deviceEnabled, deviceRetentionDays: s.deviceRetentionDays, privateEnabled: s.privateEnabled }
            : { solanaCluster: s.solanaCluster, solanaProgramId: s.solanaProgramId || null }),
      () => setSaved(true),
    );

  return (
    <form className="max-w-xl space-y-5" onSubmit={(e) => { e.preventDefault(); save(); }}>
      {section === "auth" && (
        <>
          <Field label="Project name"><input className={inputClass} value={s.name} onChange={(e) => set("name", e.target.value)} /></Field>
          <Field label="Authorized origins" hint="Exact origins, one per line. Requests and passkey ceremonies from anywhere else are rejected.">
            <textarea className={`${inputClass} font-mono text-xs`} rows={4} value={s.origins.join("\n")} onChange={(e) => set("origins", e.target.value.split(/\s+/).filter(Boolean))} />
          </Field>
          <Field label="Relying-party ID" hint="The domain passkeys are bound to. Must equal every origin's host or be a parent domain of it.">
            <input className={`${inputClass} font-mono text-xs`} value={s.rpId} onChange={(e) => set("rpId", e.target.value)} />
          </Field>
        </>
      )}
      {section === "security" && (
        <>
          <Field label="Post-quantum passkeys" hint="Require rejects authenticators that cannot create ML-DSA credentials. Few can today.">
            <select className={inputClass} value={s.pqCredentials} onChange={(e) => set("pqCredentials", e.target.value as "prefer" | "require")}>
              <option value="prefer">Prefer ML-DSA, accept classical</option>
              <option value="require">Require ML-DSA</option>
            </select>
          </Field>
          <fieldset className="text-sm">
            <legend className="text-silver">Authorization signatures (all selected must verify)</legend>
            {(["Ed25519", "ML-DSA-65"] as const).map((a) => (
              <label key={a} className="mt-2 flex items-center gap-2 text-silver">
                <input type="checkbox" className="accent-lavender" checked={s.authzAlgs.includes(a)}
                  onChange={(e) => set("authzAlgs", e.target.checked ? [...s.authzAlgs, a] : s.authzAlgs.filter((x) => x !== a))} />
                {a}
              </label>
            ))}
            {!s.authzAlgs.includes("ML-DSA-65") && <p className="mt-2 text-xs text-fail">Without ML-DSA-65, authorizations are not quantum-resistant.</p>}
          </fieldset>
          <Field label="Authorization lifetime (seconds)"><input type="number" min={30} max={900} className={inputClass} value={s.authzTtlSeconds} onChange={(e) => set("authzTtlSeconds", Number(e.target.value))} /></Field>
          <label className="flex items-center gap-2 text-sm text-silver">
            <input type="checkbox" className="accent-lavender" checked={s.deviceEnabled} onChange={(e) => set("deviceEnabled", e.target.checked)} />
            Device risk signals (users must also consent in your UI). Turning this off deletes stored device hashes.
          </label>
          <Field label="Device data retention (days)"><input type="number" min={1} max={365} className={inputClass} value={s.deviceRetentionDays} onChange={(e) => set("deviceRetentionDays", Number(e.target.value))} /></Field>
          <label className="flex items-center gap-2 text-sm text-silver">
            <input type="checkbox" className="accent-lavender" checked={s.privateEnabled} onChange={(e) => set("privateEnabled", e.target.checked)} />
            Private (zero-knowledge) authorization
          </label>
        </>
      )}
      {section === "solana" && (
        <>
          <Field label="Cluster">
            <select className={inputClass} value={s.solanaCluster ?? ""} onChange={(e) => set("solanaCluster", (e.target.value || null) as ProjectSettings["solanaCluster"])}>
              <option value="">Not used</option>
              <option value="localnet">Localnet</option>
              <option value="devnet">Devnet</option>
              <option value="mainnet-beta">Mainnet</option>
            </select>
          </Field>
          <Field label="Verifier program ID" hint="The deployed tactveil_authorization program your on-chain code calls.">
            <input className={`${inputClass} font-mono text-xs`} value={s.solanaProgramId ?? ""} onChange={(e) => set("solanaProgramId", e.target.value.trim() || null)} />
          </Field>
        </>
      )}
      <div className="flex items-center gap-4">
        <Button type="submit" variant="primary" busy={pending}>Save changes</Button>
        {saved && <span className="text-sm text-pass" role="status">Saved</span>}
      </div>
      <ErrorNote error={error} />
    </form>
  );
}

export function KeyActions({ projectId }: { projectId: string }) {
  const { pending, error, run } = useAction();
  const [fresh, setFresh] = useState<{ kind: string; value: string } | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <Button busy={pending} onClick={() => run(() => actions.createKey(projectId, "secret"), (d) => setFresh({ kind: "secret", value: d.value }))}>New secret key</Button>
        <Button busy={pending} onClick={() => run(() => actions.createKey(projectId, "publishable"), (d) => setFresh({ kind: "publishable", value: d.value }))}>New publishable key</Button>
      </div>
      {fresh && (
        <div className="max-w-xl space-y-2 text-sm">
          <p className="text-silver">{fresh.kind === "secret" ? "New secret key. Copy it now; it will not be shown again. Revoke the old key once your servers use this one." : "New publishable key."}</p>
          <CopyValue value={fresh.value} secret={fresh.kind === "secret"} />
        </div>
      )}
      <ErrorNote error={error} />
    </div>
  );
}

export function RevokeKey({ projectId, keyId }: { projectId: string; keyId: string }) {
  const { pending, error, run } = useAction();
  return (
    <>
      <Button variant="danger" busy={pending} onClick={() => confirm("Revoke this key? Requests using it fail immediately.") && run(() => actions.revokeKey(projectId, keyId))}>Revoke</Button>
      <ErrorNote error={error} />
    </>
  );
}

export function RevokeCredential({ projectId, credentialId }: { projectId: string; credentialId: string }) {
  const { pending, error, run } = useAction();
  return (
    <>
      <Button variant="danger" busy={pending} onClick={() => confirm("Revoke this passkey and end the user's sessions?") && run(() => actions.revokeCredential(projectId, credentialId))}>Revoke</Button>
      <ErrorNote error={error} />
    </>
  );
}

export function UserActions({ projectId, subject }: { projectId: string; subject: string }) {
  const { pending, error, run } = useAction();
  const download = (data: unknown) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${subject}.json` });
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="flex flex-wrap justify-end gap-1">
      <Button variant="ghost" busy={pending} onClick={() => run(() => actions.exportUser(projectId, subject), download)}>Export</Button>
      <Button variant="ghost" busy={pending} onClick={() => run(() => actions.revokePrivate(projectId, subject))}>Revoke private</Button>
      <Button variant="danger" busy={pending} onClick={() => confirm(`Delete ${subject} and all their data?`) && run(() => actions.deleteUser(projectId, subject))}>Delete</Button>
      <ErrorNote error={error} />
    </div>
  );
}

export function DeleteProject({ projectId, name }: { projectId: string; name: string }) {
  const router = useRouter();
  const [confirmName, setConfirmName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="max-w-xl space-y-3">
      <Field label={`Type "${name}" to delete this project, its keys, users and credentials`}>
        <input className={inputClass} value={confirmName} onChange={(e) => setConfirmName(e.target.value)} />
      </Field>
      <Button variant="danger" busy={pending} disabled={confirmName !== name}
        onClick={() => start(async () => {
          const r = await actions.deleteProject(projectId, confirmName);
          if (!r.ok) return setError(r.error);
          router.push("/dashboard");
          router.refresh();
        })}>
        Delete project
      </Button>
      <ErrorNote error={error} />
    </div>
  );
}
