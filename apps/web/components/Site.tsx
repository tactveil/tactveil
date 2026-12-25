import Link from "next/link";
import { highlight } from "sugar-high";
import { currentDeveloper } from "@/lib/developer";
import { Logo } from "./RidgeMark";
import { HeaderFrame, type NavItem } from "./HeaderFrame";
import { ContractFull, ContractPill } from "./ContractAddress";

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
  return <HeaderFrame nav={NAV} actions={<><ContractPill /><span className="hidden min-[1280px]:contents"><SocialLinks /></span>{actions}</>} logo={<Logo />} />;
}

const FOOTER: { heading: string; links: [string, string][] }[] = [
  { heading: "Products", links: [["/products/auth", "Auth"], ["/products/verify", "Verify"], ["/products/device", "Device"], ["/products/private", "Private"], ["/products/quantum", "Quantum"], ["/protocol", "Protocol"]] },
  { heading: "Developers", links: [["/docs", "Documentation"], ["/developers", "SDKs"], ["/playground", "Playground"], ["/api", "API index"], ["/api/openapi", "OpenAPI spec"], ["/changelog", "Changelog"], ["/status", "Status"]] },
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
          <div className="mt-4"><SocialLinks /></div>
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
        <ContractFull />
        <p>Your users&apos; biometrics stay on their devices.</p>
      </div>
      <p aria-hidden className="pointer-events-none select-none px-3 text-center text-[clamp(5rem,21vw,19rem)] font-semibold leading-[0.78] tracking-[-0.06em] bg-gradient-to-b from-line-strong/80 to-transparent bg-clip-text text-transparent">
        Tactveil
      </p>
    </footer>
  );
}

const socials = [
  // https://raw.githubusercontent.com/simple-icons/simple-icons/develop/icons/x.svg
  { label: "X", href: process.env.TACTVEIL_X_URL || "https://x.com/tactveil", width: 16, viewBox: "0 0 24 24", d: "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z" },
  // https://raw.githubusercontent.com/primer/octicons/main/icons/mark-github-16.svg
  { label: "GitHub", href: process.env.TACTVEIL_REPO_URL || "https://github.com/tactveil/tactveil", width: 19, viewBox: "0 0 16 16", d: "M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" },
  // https://raw.githubusercontent.com/npm/logos/master/npm%20logo/npm-logo-black.svg
  { label: "npm", href: "https://www.npmjs.com/~tactveil", width: 32, viewBox: "0 0 780 250", d: "M240,250h100v-50h100V0H240V250z M340,50h50v100h-50V50z M480,0v200h100V50h50v150h50V50h50v150h50V0H480z  M0,200h100V50h50v150h50V0H0V200z" },
];

function SocialLinks() {
  return (
    <ul className="flex items-center gap-1">
      {socials.map(({ label, href, width, viewBox, d }) => (
        <li key={label}>
          <a href={href} aria-label={`Tactveil on ${label}`} title={label} rel="me noopener noreferrer" target="_blank"
            className="flex h-9 min-w-9 items-center justify-center rounded-full px-1 text-silver transition-colors hover:bg-surface hover:text-ink">
            <svg width={width} height="20" viewBox={viewBox} fill="currentColor" aria-hidden="true"><path d={d} /></svg>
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
