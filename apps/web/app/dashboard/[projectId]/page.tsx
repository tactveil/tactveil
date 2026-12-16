import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { many, one } from "@/lib/db";
import { ORIGIN, ownedProject, requireDeveloper } from "@/lib/developer";
import { COSE_NAMES, isPqAlg } from "@/lib/passkeys";
import { CodeBlock } from "@/components/Site";
import { DeleteProject, KeyActions, RevokeCredential, RevokeKey, SettingsForm, UserActions, type ProjectSettings } from "@/components/dashboard/Controls";
import { integrationSnippets } from "@/components/dashboard/snippets";

export const metadata: Metadata = { title: "Project", robots: { index: false } };

const TABS = [
  ["overview", "Overview"],
  ["integrate", "Integrate"],
  ["keys", "API keys"],
  ["domains", "Domains"],
  ["users", "Users"],
  ["security", "Security policy"],
  ["private", "Private"],
  ["events", "Events"],
  ["solana", "Solana"],
  ["settings", "Settings"],
] as const;
type Tab = (typeof TABS)[number][0];

const fmt = (d: string | Date | null) => (d ? new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "-");

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const dev = await requireDeveloper();
  const p = await ownedProject(dev.id, (await params).projectId).catch(() => notFound());
  const requested = (await searchParams).tab;
  const tab = (TABS.find(([k]) => k === requested)?.[0] ?? "overview") as Tab;
  const settings: ProjectSettings = {
    id: p.id, name: p.name, origins: p.origins, rpId: p.rp_id, pqCredentials: p.pq_credentials, authzAlgs: p.authz_algs,
    authzTtlSeconds: p.authz_ttl_seconds, deviceEnabled: p.device_enabled, deviceRetentionDays: p.device_retention_days,
    privateEnabled: p.private_enabled, solanaCluster: p.solana_cluster as ProjectSettings["solanaCluster"], solanaProgramId: p.solana_program_id,
  };

  return (
    <div className="py-10">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">{p.name}</h1>
        <span className="font-mono text-xs text-slate">{p.id}</span>
        <span className="rounded border border-line-strong px-1.5 py-0.5 text-xs text-silver">{p.environment}</span>
      </div>
      <nav aria-label="Project sections" className="mt-6 flex gap-5 overflow-x-auto border-b border-line text-sm">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`?tab=${k}`} aria-current={tab === k ? "page" : undefined}
            className={`shrink-0 border-b-2 pb-2.5 ${tab === k ? "border-lavender text-ink" : "border-transparent text-slate hover:text-ink"}`}>
            {label}
          </Link>
        ))}
      </nav>
      <div className="mt-8">
        {tab === "overview" && <Overview projectId={p.id} />}
        {tab === "integrate" && <Integrate projectId={p.id} />}
        {tab === "keys" && <Keys projectId={p.id} />}
        {tab === "domains" && <SettingsForm initial={settings} section="auth" />}
        {tab === "users" && <Users projectId={p.id} />}
        {tab === "security" && <SettingsForm initial={settings} section="security" />}
        {tab === "private" && <Private projectId={p.id} enabled={p.private_enabled} />}
        {tab === "events" && <Events projectId={p.id} />}
        {tab === "solana" && (
          <div className="space-y-6">
            <p className="measure text-sm text-silver">
              Optional. Configure this only if your Solana program verifies Tactveil authorizations on-chain. See the <Link className="text-lavender underline underline-offset-4" href="/protocol">protocol guide</Link>.
            </p>
            <SettingsForm initial={settings} section="solana" />
          </div>
        )}
        {tab === "settings" && <DeleteProject projectId={p.id} name={p.name} />}
      </div>
    </div>
  );
}

async function Overview({ projectId }: { projectId: string }) {
  const counts = await many<{ type: string; outcome: string; n: string }>(
    `SELECT type, outcome, count(*) AS n FROM events WHERE project_id=$1 AND created_at > now() - interval '30 days' GROUP BY type, outcome ORDER BY type`,
    [projectId],
  );
  const totals = await one<{ users: string; creds: string; pq: string; sessions: string }>(
    `SELECT (SELECT count(*) FROM users WHERE project_id=$1) AS users,
            (SELECT count(*) FROM credentials WHERE project_id=$1 AND revoked_at IS NULL) AS creds,
            (SELECT count(*) FROM credentials WHERE project_id=$1 AND revoked_at IS NULL AND alg BETWEEN -50 AND -48) AS pq,
            (SELECT count(*) FROM sessions WHERE project_id=$1 AND revoked_at IS NULL AND expires_at > now()) AS sessions`,
    [projectId],
  );
  const byType = new Map<string, { success: number; failure: number }>();
  for (const c of counts) {
    const e = byType.get(c.type) ?? { success: 0, failure: 0 };
    byType.set(c.type, { ...e, [c.outcome]: Number(c.n) });
  }
  const stats: [string, string][] = [
    ["Users", String(totals?.users ?? 0)],
    ["Active passkeys", String(totals?.creds ?? 0)],
    ["Post-quantum passkeys", String(totals?.pq ?? 0)],
    ["Live sessions", String(totals?.sessions ?? 0)],
  ];
  return (
    <div className="space-y-10">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4">
        {stats.map(([k, v]) => (
          <div key={k} className="bg-obsidian px-5 py-4">
            <dt className="text-sm text-slate">{k}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <section>
        <h2 className="text-lg font-semibold">Activity, last 30 days</h2>
        {byType.size === 0 ? (
          <p className="mt-3 text-sm text-slate">No activity yet. Follow the Integrate tab, then sign in once from your app.</p>
        ) : (
          <table className="mt-4 w-full max-w-2xl text-left text-sm">
            <thead className="text-slate"><tr className="border-b border-line-strong"><th className="py-2 font-medium">Event</th><th className="py-2 text-right font-medium">Succeeded</th><th className="py-2 text-right font-medium">Rejected</th></tr></thead>
            <tbody>
              {[...byType].map(([type, v]) => (
                <tr key={type} className="border-b border-line">
                  <td className="py-2 font-mono text-xs text-silver">{type}</td>
                  <td className="py-2 text-right tabular-nums text-silver">{v.success}</td>
                  <td className={`py-2 text-right tabular-nums ${v.failure ? "text-fail" : "text-silver"}`}>{v.failure}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

async function Integrate({ projectId }: { projectId: string }) {
  const pk = await one<{ value: string }>(`SELECT value FROM api_keys WHERE project_id=$1 AND kind='publishable' AND revoked_at IS NULL ORDER BY created_at DESC LIMIT 1`, [projectId]);
  const snippets = integrationSnippets(pk?.value ?? "pk_…", ORIGIN());
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      {snippets.map((s) => (
        <section key={s.title} className="min-w-0">
          <h2 className="text-lg font-semibold">{s.title}</h2>
          <p className="mt-1 mb-4 text-sm text-silver">{s.note}</p>
          <CodeBlock label={s.file} code={s.code} />
        </section>
      ))}
    </div>
  );
}

async function Keys({ projectId }: { projectId: string }) {
  const keys = await many<{ id: string; kind: string; value: string | null; hint: string; created_at: string; last_used_at: string | null; revoked_at: string | null }>(
    `SELECT id, kind, value, hint, created_at, last_used_at, revoked_at FROM api_keys WHERE project_id=$1 ORDER BY revoked_at NULLS FIRST, created_at DESC`, [projectId]);
  return (
    <div className="space-y-8">
      <p className="measure text-sm text-silver">
        Publishable keys identify your project in the browser and only work from authorized origins. Secret keys belong on your server; Tactveil stores only their SHA-256. To rotate, create a new key, deploy it, then revoke the old one.
      </p>
      <KeyActions projectId={projectId} />
      <table className="w-full text-left text-sm">
        <thead className="text-slate"><tr className="border-b border-line-strong"><th className="py-2 font-medium">Type</th><th className="py-2 font-medium">Key</th><th className="py-2 font-medium">Created</th><th className="py-2 font-medium">Last used</th><th className="py-2 font-medium">Status</th><th /></tr></thead>
        <tbody>
          {keys.map((k) => (
            <tr key={k.id} className="border-b border-line">
              <td className="py-2.5 text-silver">{k.kind}</td>
              <td className="max-w-[18rem] truncate py-2.5 font-mono text-xs text-silver">{k.value ?? `sk_…${k.hint}`}</td>
              <td className="py-2.5 text-silver">{fmt(k.created_at)}</td>
              <td className="py-2.5 text-silver">{fmt(k.last_used_at)}</td>
              <td className={`py-2.5 ${k.revoked_at ? "text-slate" : "text-silver"}`}>{k.revoked_at ? "revoked" : "active"}</td>
              <td className="py-2.5 text-right">{!k.revoked_at && <RevokeKey projectId={projectId} keyId={k.id} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function Users({ projectId }: { projectId: string }) {
  const users = await many<{ id: string; created_at: string }>(`SELECT id, created_at FROM users WHERE project_id=$1 ORDER BY created_at DESC LIMIT 200`, [projectId]);
  if (users.length === 0) return <p className="text-sm text-slate">No users yet.</p>;
  const creds = await many<{ id: string; user_id: string; alg: number; device_type: string; backed_up: boolean; last_used_at: string | null; revoked_at: string | null }>(
    `SELECT id, user_id, alg, device_type, backed_up, last_used_at, revoked_at FROM credentials WHERE project_id=$1 AND user_id = ANY($2)`,
    [projectId, users.map((u) => u.id)],
  );
  return (
    <div className="space-y-8">
      {users.map((u) => (
        <section key={u.id} className="border-b border-line pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-mono text-sm text-ink">{u.id}</h2>
              <p className="text-xs text-slate">Created {fmt(u.created_at)}</p>
            </div>
            <UserActions projectId={projectId} subject={u.id} />
          </div>
          <table className="mt-3 w-full text-left text-sm">
            <tbody>
              {creds.filter((c) => c.user_id === u.id).map((c) => (
                <tr key={c.id} className="border-t border-line/60">
                  <td className="py-2 pr-3 text-silver">{COSE_NAMES[c.alg] ?? c.alg}{isPqAlg(c.alg) && <span className="ml-2 text-xs text-lavender">post-quantum</span>}</td>
                  <td className="py-2 pr-3 text-silver">{c.device_type === "multiDevice" ? "synced passkey" : "device-bound"}{c.backed_up ? ", backed up" : ""}</td>
                  <td className="py-2 pr-3 text-slate">last used {fmt(c.last_used_at)}</td>
                  <td className="py-2 text-right">{c.revoked_at ? <span className="text-slate">revoked</span> : <RevokeCredential projectId={projectId} credentialId={c.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  );
}

async function Private({ projectId, enabled }: { projectId: string; enabled: boolean }) {
  const roots = await many<{ version: number; root: string; size: number; revocation: boolean; created_at: string }>(
    `SELECT version, root, size, revocation, created_at FROM private_roots WHERE project_id=$1 ORDER BY version DESC LIMIT 20`, [projectId]);
  const members = await one<{ active: string; revoked: string; nullifiers: string }>(
    `SELECT (SELECT count(*) FROM private_members WHERE project_id=$1 AND revoked_at IS NULL) AS active,
            (SELECT count(*) FROM private_members WHERE project_id=$1 AND revoked_at IS NOT NULL) AS revoked,
            (SELECT count(*) FROM nullifiers WHERE project_id=$1) AS nullifiers`, [projectId]);
  return (
    <div className="space-y-8">
      {!enabled && <p className="text-sm text-fail">Private authorization is off. Turn it on under Security policy.</p>}
      <p className="measure text-sm text-silver">
        Members are commitments to secrets held in users&apos; browsers. Tactveil knows which user enrolled which commitment (the issuer view). Your backend sees only that some member proved, plus a per-scope nullifier. Revocation publishes a new root, and proofs against roots older than the latest revocation are rejected.
      </p>
      <dl className="flex flex-wrap gap-10 text-sm">
        <div><dt className="text-slate">Active members</dt><dd className="text-xl tabular-nums">{String(members?.active ?? 0)}</dd></div>
        <div><dt className="text-slate">Revoked</dt><dd className="text-xl tabular-nums">{String(members?.revoked ?? 0)}</dd></div>
        <div><dt className="text-slate">Nullifiers used</dt><dd className="text-xl tabular-nums">{String(members?.nullifiers ?? 0)}</dd></div>
      </dl>
      {roots.length > 0 && (
        <table className="w-full text-left text-sm">
          <thead className="text-slate"><tr className="border-b border-line-strong"><th className="py-2 font-medium">Root version</th><th className="py-2 font-medium">Root</th><th className="py-2 font-medium">Leaves</th><th className="py-2 font-medium">Reason</th><th className="py-2 font-medium">Published</th></tr></thead>
          <tbody>
            {roots.map((r) => (
              <tr key={r.version} className="border-b border-line">
                <td className="py-2 tabular-nums text-silver">{r.version}</td>
                <td className="max-w-[16rem] truncate py-2 font-mono text-xs text-silver">{r.root}</td>
                <td className="py-2 tabular-nums text-silver">{r.size}</td>
                <td className="py-2 text-silver">{r.revocation ? "revocation" : "enrollment"}</td>
                <td className="py-2 text-silver">{fmt(r.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

async function Events({ projectId }: { projectId: string }) {
  const events = await many<{ id: string; type: string; outcome: string; subject: string | null; detail: Record<string, unknown>; created_at: string }>(
    `SELECT id, type, outcome, subject, detail, created_at FROM events WHERE project_id=$1 ORDER BY created_at DESC LIMIT 200`, [projectId]);
  if (events.length === 0) return <p className="text-sm text-slate">No events yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-left text-sm">
        <thead className="text-slate"><tr className="border-b border-line-strong"><th className="py-2 font-medium">Time</th><th className="py-2 font-medium">Event</th><th className="py-2 font-medium">Outcome</th><th className="py-2 font-medium">Subject</th><th className="py-2 font-medium">Detail</th></tr></thead>
        <tbody>
          {events.map((e) => (
            <tr key={String(e.id)} className="border-b border-line align-top">
              <td className="whitespace-nowrap py-2 pr-3 text-silver">{fmt(e.created_at)}</td>
              <td className="py-2 pr-3 font-mono text-xs text-silver">{e.type}</td>
              <td className={`py-2 pr-3 ${e.outcome === "failure" ? "text-fail" : "text-silver"}`}>{e.outcome}</td>
              <td className="py-2 pr-3 font-mono text-xs text-slate">{e.subject ?? "-"}</td>
              <td className="py-2 font-mono text-xs text-slate">{JSON.stringify(e.detail)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
