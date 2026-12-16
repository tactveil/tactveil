import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CodeBlock, PageGlow } from "@/components/Site";
import { PRODUCTS } from "./content";

export function generateStaticParams() {
  return Object.keys(PRODUCTS).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = PRODUCTS[(await params).slug];
  if (!p) return {};
  return { title: `${p.name}: ${p.title}`, description: p.lead, alternates: { canonical: `/products/${(await params).slug}` } };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const p = PRODUCTS[slug];
  if (!p) notFound();
  return (
    <div className="relative">
      <PageGlow />
    <div className="relative mx-auto max-w-6xl px-5 pt-36 sm:px-8 sm:pt-44">
      <nav aria-label="Products" className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate">
        {Object.entries(PRODUCTS).map(([s, x]) => (
          <Link key={s} href={`/products/${s}`} aria-current={s === slug ? "page" : undefined} className={s === slug ? "text-lavender" : "hover:text-ink"}>
            {x.name}
          </Link>
        ))}
        <Link href="/protocol" className="hover:text-ink">Protocol</Link>
      </nav>
      <h1 className="headline mt-10 max-w-3xl text-[clamp(2.5rem,6vw,4.2rem)]">{p.title}</h1>
      <p className="lede measure mt-6">{p.lead}</p>
      <div className="mt-9 flex flex-wrap gap-3">
        <Link href={p.demo} className="btn btn-primary">Try it in the playground</Link>
        <Link href="/docs" className="btn btn-quiet">Read the docs</Link>
      </div>

      <section aria-labelledby="how" className="mt-20 grid gap-12 lg:grid-cols-[1fr_1fr]">
        <div>
          <h2 id="how" className="text-2xl font-semibold tracking-[-0.02em]">How it works</h2>
          <ol className="mt-6 space-y-6">
            {p.steps.map(([t, d], i) => (
              <li key={t} className="grid grid-cols-[2rem_1fr] gap-2">
                <span className="tabular-nums text-lavender">{i + 1}</span>
                <div>
                  <p className="text-ink">{t}</p>
                  <p className="mt-1 text-sm text-silver">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="min-w-0 lg:pt-14">
          <CodeBlock code={p.code} />
        </div>
      </section>

      <section aria-labelledby="guarantees" className="mt-20 grid gap-10 border-t border-line pt-12 md:grid-cols-2">
        <div>
          <h2 id="guarantees" className="text-lg font-semibold">What it proves</h2>
          <ul className="mt-4 space-y-3 text-silver">
            {p.proves.map((x) => <li key={x} className="border-l-2 border-pass/60 pl-4">{x}</li>)}
          </ul>
        </div>
        <div>
          <h2 className="text-lg font-semibold">Where the guarantee ends</h2>
          <ul className="mt-4 space-y-3 text-silver">
            {p.notProves.map((x) => <li key={x} className="border-l-2 border-line-strong pl-4">{x}</li>)}
          </ul>
        </div>
      </section>
    </div>
    </div>
  );
}
