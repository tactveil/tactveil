import type { Metadata } from "next";
import Link from "next/link";
import { many } from "@/lib/db";
import { requireDeveloper } from "@/lib/developer";
import { CreateProject } from "@/components/dashboard/Controls";

export const metadata: Metadata = { title: "Projects", robots: { index: false } };

interface Row { id: string; name: string; environment: string; rp_id: string; users: string; events: string; created_at: string }

export default async function Projects() {
  const dev = await requireDeveloper();
  const projects = await many<Row>(
    `SELECT p.id, p.name, p.environment, p.rp_id, p.created_at,
       (SELECT count(*) FROM users u WHERE u.project_id = p.id) AS users,
       (SELECT count(*) FROM events e WHERE e.project_id = p.id AND e.created_at > now() - interval '7 days') AS events
     FROM projects p WHERE p.developer_id = $1 ORDER BY p.created_at DESC`,
    [dev.id],
  );
  return (
    <div className="grid gap-12 py-10 lg:grid-cols-[1fr_22rem]">
      <section aria-labelledby="projects-h">
        <h1 id="projects-h" className="text-2xl font-semibold tracking-[-0.02em]">Projects</h1>
        {projects.length === 0 ? (
          <p className="mt-6 text-silver">No projects yet. Create one to get your keys; it takes under a minute.</p>
        ) : (
          <table className="mt-6 w-full text-left text-sm">
            <thead className="text-slate">
              <tr className="border-b border-line-strong">
                <th className="py-2 pr-4 font-medium">Name</th>
                <th className="py-2 pr-4 font-medium">Environment</th>
                <th className="py-2 pr-4 font-medium">Relying party</th>
                <th className="py-2 pr-4 text-right font-medium">Users</th>
                <th className="py-2 text-right font-medium">Events (7 days)</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id} className="border-b border-line">
                  <td className="py-3 pr-4">
                    <Link href={`/dashboard/${p.id}`} className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-lavender">{p.name}</Link>
                  </td>
                  <td className="py-3 pr-4 text-silver">{p.environment}</td>
                  <td className="py-3 pr-4 font-mono text-xs text-silver">{p.rp_id}</td>
                  <td className="py-3 pr-4 text-right tabular-nums text-silver">{p.users}</td>
                  <td className="py-3 text-right tabular-nums text-silver">{p.events}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section aria-labelledby="new-h" className="lg:border-l lg:border-line lg:pl-10">
        <h2 id="new-h" className="text-lg font-semibold">New project</h2>
        <div className="mt-4">
          <CreateProject />
        </div>
      </section>
    </div>
  );
}
