import Link from "next/link";
import { RidgeMark } from "@/components/RidgeMark";
import { PageGlow } from "@/components/Site";

export default function NotFound() {
  return (
    <div className="relative">
      <PageGlow />
      <div className="relative mx-auto flex min-h-[80svh] max-w-xl flex-col items-center justify-center px-5 pt-28 text-center">
        <RidgeMark digest="0000000000000000000000000000000000000000000000000000000000000404" size={200} rings={9} className="h-28 w-28 text-lavender/70" />
        <h1 className="headline mt-8 text-[clamp(2.2rem,5vw,3.4rem)]">No match for this page.</h1>
        <p className="lede mt-4">The address may have moved, or the link was mistyped.</p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn btn-primary">Go to the home page</Link>
          <Link href="/docs" className="btn btn-quiet">Open the docs</Link>
        </div>
      </div>
    </div>
  );
}
