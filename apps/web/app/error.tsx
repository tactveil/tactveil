"use client";
import { useEffect } from "react";
import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto flex min-h-[80svh] max-w-xl flex-col items-center justify-center px-5 pt-28 text-center">
      <h1 className="headline text-[clamp(2.2rem,5vw,3.4rem)]">This page failed to load.</h1>
      <p className="lede mt-4">
        Try again. If it keeps failing, check the status page.
        {error.digest && <span className="mt-2 block font-mono text-xs text-slate">Reference: {error.digest}</span>}
      </p>
      <div className="mt-9 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className="btn btn-primary">Try again</button>
        <Link href="/status" className="btn btn-quiet">View status</Link>
      </div>
    </div>
  );
}
