import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { currentDeveloper } from "@/lib/developer";
import { SignOutButton } from "@/components/dashboard/Controls";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const dev = await currentDeveloper();
  if (!dev) redirect("/login");
  return (
    <div className="mx-auto max-w-6xl px-5 pt-28 sm:px-8">
      <div className="flex items-center justify-between border-b border-line pb-4 text-sm">
        <Link href="/dashboard" className="text-silver hover:text-ink">
          {dev.display_name}
        </Link>
        <SignOutButton />
      </div>
      {children}
    </div>
  );
}
