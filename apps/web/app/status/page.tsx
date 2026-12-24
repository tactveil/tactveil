import type { Metadata } from "next";
import { Page } from "@/components/Site";
import { one } from "@/lib/db";
import { publishedKeys } from "@/lib/crypto";

export const metadata: Metadata = { title: "Status", alternates: { canonical: "/status" } };
export const dynamic = "force-dynamic";

async function probe(name: string, fn: () => Promise<string>): Promise<[string, boolean, string, number]> {
  const t0 = performance.now();
  try {
    const detail = await fn();
    return [name, true, detail, Math.round(performance.now() - t0)];
  } catch (e) {
    // Public page: log the cause server-side, never show it.
    console.error(`status probe "${name}" failed`, e);
    return [name, false, "check failed", Math.round(performance.now() - t0)];
  }
}

export default async function Status() {
  const checks = await Promise.all([
    probe("Database", async () => ((await one<{ ok: number }>("SELECT 1 AS ok"))?.ok === 1 ? "reachable" : "unexpected result")),
    probe("Issuer keys", async () => `${(await publishedKeys()).keys.filter((k) => k.status === "active").length} active signing keys, manifest signed`),
  ]);
  const programId = process.env.NEXT_PUBLIC_TACTVEIL_SOLANA_PROGRAM_ID;
  const cluster = process.env.NEXT_PUBLIC_TACTVEIL_SOLANA_CLUSTER ?? "devnet";
  return (
    <Page title="Status" lead={`Live checks from this server, run at ${new Date().toUTCString()}.`}>
      <table>
        <thead><tr><th>Component</th><th>State</th><th>Detail</th><th>Latency</th></tr></thead>
        <tbody>
          {checks.map(([n, ok, d, ms]) => (
            <tr key={n}><td>{n}</td><td className={ok ? "!text-pass" : "!text-fail"}>{ok ? "operational" : "failing"}</td><td>{d}</td><td>{ms} ms</td></tr>
          ))}
          {programId && (
            <tr><td>Solana verifier</td><td>Program selected</td><td>{cluster}, program <code>{programId}</code></td><td>-</td></tr>
          )}
        </tbody>
      </table>
      <p>Solana mainnet issuer initialization is pending. The database and signing checks above cover the web API. <a href="https://explorer.solana.com/address/E7ztqP2Hy3BwKsaDc8jRRBFh8GmDhsdoAa53CgaCQXmH">Check the issuer account</a>.</p>
    </Page>
  );
}
