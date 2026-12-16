import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentDeveloper } from "@/lib/developer";
import { DeveloperAuth } from "@/components/dashboard/DeveloperAuth";
import { AuthShell } from "@/components/AuthShell";

export const metadata: Metadata = { title: "Create your Tactveil account", alternates: { canonical: "/signup" } };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (await currentDeveloper()) redirect("/dashboard");
  return (
    <AuthShell title="Create your account" lead="It takes one touch. You'll have test keys a minute from now.">
      <DeveloperAuth mode="signup" />
    </AuthShell>
  );
}
