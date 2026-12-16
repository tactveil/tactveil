import { ridgePaths } from "./ridge";

interface RidgeMarkProps {
  digest: string;
  size?: number;
  rings?: number;
  strokeWidth?: number;
  className?: string;
  title?: string;
}

/** Brand mark and hero visual. Decorative unless a title is given. */
export function RidgeMark({ digest, size = 200, rings, strokeWidth = 1.4, className, title }: RidgeMarkProps) {
  const paths = ridgePaths(digest, { rings, size });
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      fill="none"
    >
      {paths.map((p, i) => (
        <path key={i} d={p.d} stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" opacity={p.opacity} />
      ))}
    </svg>
  );
}

/** Fixed digest for the logo: SHA-256("tactveil"). */
export const BRAND_DIGEST = "a2c1f8a1ac949a2d56fe4d9354fd229d074f3e38034a40f7e615031a908c453b";

export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ""}`}>
      <RidgeMark digest={BRAND_DIGEST} size={100} rings={6} strokeWidth={5} className="h-6 w-6 text-lavender" />
      <span className="text-[1.05rem] font-semibold tracking-[-0.01em] text-ink">Tactveil</span>
    </span>
  );
}
