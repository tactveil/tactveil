import Link from "next/link";
import { highlight } from "sugar-high";
import { currentDeveloper } from "@/lib/developer";
import { Logo } from "./RidgeMark";
import { HeaderFrame, type NavItem } from "./HeaderFrame";

const NAV: NavItem[] = [
  { href: "/products/auth", label: "Products" },
  { href: "/protocol", label: "Protocol" },
  { href: "/playground", label: "Playground" },
  { href: "/docs", label: "Docs" },
  { href: "/verify", label: "Verify" },
  { href: "/security", label: "Security" },
  { href: "/pricing", label: "Pricing" },
];

async function signedIn(): Promise<boolean> {
  try {
    return (await currentDeveloper()) !== null;
  } catch (e) {
    // The header must render even when the database is down (status and error pages depend on it).
    console.error("header: session lookup failed", e);
    return false;
  }
}

export async function SiteHeader() {
  const dev = await signedIn();
  const actions = dev ? (
    <Link href="/dashboard" className="btn btn-primary !px-4 !py-1.5 !text-sm">
      Dashboard
    </Link>
  ) : (
    <>
      <Link href="/login" className="rounded-full px-3 py-1.5 text-slate transition-colors hover:text-ink">
        Sign in
      </Link>
      <Link href="/signup" className="btn btn-primary !px-4 !py-1.5 !text-sm">
        Start building
      </Link>
    </>
  );
  return <HeaderFrame nav={NAV} actions={actions} logo={<Logo />} />;
}

const FOOTER: { heading: string; links: [string, string][] }[] = [
  { heading: "Products", links: [["/products/auth", "Auth"], ["/products/verify", "Verify"], ["/products/device", "Device"], ["/products/private", "Private"], ["/products/quantum", "Quantum"], ["/protocol", "Protocol"]] },
  { heading: "Developers", links: [["/docs", "Documentation"], ["/developers", "SDKs"], ["/playground", "Playground"], ["/api/openapi", "OpenAPI spec"], ["/changelog", "Changelog"], ["/status", "Status"]] },
  { heading: "Trust", links: [["/verify", "Verify it yourself"], ["/security", "Security"], ["/architecture", "Architecture"], ["/privacy", "Privacy"], ["/terms", "Terms"]] },
  { heading: "Company", links: [["/about", "About"], ["/pricing", "Pricing"]] },
];

export function SiteFooter() {
  return (
    <footer className="relative mt-24 overflow-hidden border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 pb-10 pt-16 sm:px-8 md:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm text-slate">Biometric security that never sees a biometric.</p>
          <SocialLinks />
        </div>
        {FOOTER.map((col) => (
          <nav key={col.heading} aria-label={col.heading}>
            <h2 className="text-sm font-medium text-ink">{col.heading}</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate">
              {col.links.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="transition-colors hover:text-ink">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-4 px-5 pb-8 text-xs text-slate sm:px-8">
        <p>© {new Date().getFullYear()} Tactveil</p>
        <p>Your users&apos; biometrics stay on their devices.</p>
      </div>
      <p aria-hidden className="pointer-events-none select-none px-3 text-center text-[clamp(5rem,21vw,19rem)] font-semibold leading-[0.78] tracking-[-0.06em] bg-gradient-to-b from-line-strong/80 to-transparent bg-clip-text text-transparent">
        Tactveil
      </p>
    </footer>
  );
}

/** Public source and X profile, shown only when configured, so visitors and reviewers can find who is behind it. */
function SocialLinks() {
  const links = [
    [process.env.TACTVEIL_REPO_URL, "Source code"],
    [process.env.TACTVEIL_X_URL, "X"],
  ].filter((l): l is [string, string] => Boolean(l[0]));
  if (links.length === 0) return null;
  return (
    <ul className="mt-5 flex gap-4 text-sm">
      {links.map(([href, label]) => (
        <li key={href}>
          <a href={href} rel="me noopener" className="text-silver underline decoration-line-strong underline-offset-4 hover:text-ink">
            {label}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Shared frame for long-form pages. */
export function Page({ title, lead, children }: { title: string; lead?: string; children: React.ReactNode }) {
  return (
    <div className="relative">
      <PageGlow />
      <div className="relative mx-auto max-w-6xl px-5 pt-36 sm:px-8 sm:pt-44">
        <h1 className="headline max-w-3xl text-[clamp(2.5rem,6vw,4.2rem)]">{title}</h1>
        {lead && <p className="lede measure mt-6">{lead}</p>}
        <div className="prose-tv measure mt-12">{children}</div>
      </div>
    </div>
  );
}

/** Soft lavender light at the top of inner pages. Static CSS, no WebGL. */
export function PageGlow() {
  return <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[34rem] bg-[radial-gradient(60%_60%_at_50%_0%,rgb(111_124_240/0.22),transparent_70%)]" />;
}

export function CodeBlock({ code, label }: { code: string; label?: string }) {
  return (
    <figure className="panel overflow-hidden">
      {label && (
        <figcaption className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-xs text-slate">
          <span aria-hidden className="flex gap-1.5">
            <span className="h-2 w-2 rounded-full bg-line-strong" />
            <span className="h-2 w-2 rounded-full bg-line-strong" />
            <span className="h-2 w-2 rounded-full bg-line-strong" />
          </span>
          <span className="ml-2">{label}</span>
        </figcaption>
      )}
      <pre tabIndex={0} aria-label={label ? `${label} code` : "Code example"} className="sh overflow-x-auto p-5 font-mono text-[0.8rem] leading-relaxed text-silver">
        {/* Highlighted from static strings in this repository, never from user input. */}
        <code dangerouslySetInnerHTML={{ __html: highlight(code) }} />
      </pre>
    </figure>
  );
}
