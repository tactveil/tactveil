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

/**
 * Brand mark on a 64-unit grid: a fingertip split down the middle. Ridges on the left, a solid
 * seal on the right. Source of truth for public/brand/tactveil-mark.svg and app/icon.svg.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden className={className}>
      <g stroke="currentColor" strokeWidth={4}>
        <path d="M32 8a18 18 0 0 0-18 18v12a18 18 0 0 0 18 18" />
        <path d="M32 15a11 11 0 0 0-11 11v12a11 11 0 0 0 11 11" />
        <path d="M32 22a4 4 0 0 0-4 4v12a4 4 0 0 0 4 4" />
      </g>
      <path fill="currentColor" d="M35 6.23A20 20 0 0 1 52 26v12a20 20 0 0 1-17 19.77z" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ""}`}>
      <BrandMark className="h-7 w-7 text-lavender" />
      <span className="text-[1.05rem] font-semibold tracking-[-0.01em] text-ink">Tactveil</span>
    </span>
  );
}
