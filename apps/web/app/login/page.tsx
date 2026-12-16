import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentDeveloper } from "@/lib/developer";
import { safeNextPath } from "@/lib/next-path";
import { DeveloperAuth } from "@/components/dashboard/DeveloperAuth";
import { AuthShell } from "@/components/AuthShell";

export const metadata: Metadata = { title: "Sign in to Tactveil", alternates: { canonical: "/login" } };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safeNextPath((await searchParams).next);
  if (await currentDeveloper()) redirect(next);
  return (
    <AuthShell title="Welcome back" lead="Sign in with the passkey you created for Tactveil.">
      <DeveloperAuth mode="login" next={next} />
    </AuthShell>
  );
}
