"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";

export interface NavItem {
  href: string;
  label: string;
}

/** Client half of the header: scroll state and the mobile menu. */
export function HeaderFrame({ nav, actions, logo }: { nav: NavItem[]; actions: ReactNode; logo: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  // The menu belongs to the page it was opened on, so navigating closes it without an effect.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpenOn(null);
      document.getElementById("menu-toggle")?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:rounded focus:bg-surface focus:px-3 focus:py-1.5">
        Skip to content
      </a>
      <div
        className={`mx-auto flex h-14 max-w-6xl items-center gap-6 rounded-full border px-4 transition-[background-color,border-color,box-shadow] duration-300 sm:px-5 ${
          scrolled || open ? "border-line/80 bg-obsidian/75 shadow-[0_10px_40px_-20px_rgb(0_0_0/0.9)] backdrop-blur-xl" : "border-transparent bg-transparent"
        }`}
      >
        <Link href="/" aria-label="Tactveil home" className="shrink-0">
          {logo}
        </Link>
        <nav aria-label="Main" className="hidden flex-1 items-center justify-center gap-1 text-sm min-[1120px]:flex">
          {nav.map((n) => {
            const active = pathname === n.href || (n.href !== "/" && pathname.startsWith(n.href.replace(/\/[^/]+$/, "") + "/") && n.href.startsWith("/products"));
            return (
              <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={`rounded-full px-2 py-1.5 transition-colors ${active ? "text-ink" : "text-slate hover:text-ink"}`}>
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto hidden items-center gap-2 text-sm min-[1120px]:flex">{actions}</div>
        <button
          type="button"
          className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-full text-ink min-[1120px]:hidden"
          aria-expanded={open}
          id="menu-toggle"
          aria-controls={open ? "mobile-menu" : undefined}
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpenOn(open ? null : pathname)}
        >
          <span aria-hidden className="relative block h-3 w-4">
            <span className={`absolute left-0 block h-px w-4 bg-current transition-transform duration-300 ${open ? "top-1.5 rotate-45" : "top-0"}`} />
            <span className={`absolute left-0 block h-px w-4 bg-current transition-transform duration-300 ${open ? "top-1.5 -rotate-45" : "top-3"}`} />
          </span>
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mt-2 max-w-6xl rounded-3xl border border-line/80 bg-obsidian/90 p-5 backdrop-blur-xl min-[1120px]:hidden"
          >
            <nav aria-label="Main (mobile)" className="grid gap-1">
              {nav.map((n) => (
                <Link key={n.href} href={n.href} onClick={() => setOpenOn(null)} className="rounded-xl px-3 py-2.5 text-lg text-silver hover:bg-raised hover:text-ink">
                  {n.label}
                </Link>
              ))}
            </nav>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4 text-sm">{actions}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
