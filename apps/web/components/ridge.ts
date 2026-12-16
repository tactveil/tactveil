/**
 * Ridge geometry: concentric, perturbed contours derived from a hex digest. It looks like a
 * fingerprint but is computed from a commitment, never from biometric data. Same digest, same mark.
 */
export interface RidgePath {
  d: string;
  opacity: number;
}

function bytesOf(hex: string): number[] {
  const clean = (hex.replace(/[^0-9a-f]/gi, "") || "0").padEnd(64, "0");
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 2) out.push(parseInt(clean.slice(i, i + 2), 16));
  return out;
}

function smoothClosedOrOpen(points: [number, number][], closed: boolean): string {
  // Catmull-Rom to cubic Bézier.
  const n = points.length;
  const at = (i: number) => points[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  let d = `M${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
  }
  return closed ? d + " Z" : d;
}

export function ridgePaths(hex: string, opts: { rings?: number; size?: number } = {}): RidgePath[] {
  const raw = bytesOf(hex);
  const b = (i: number) => raw[i % raw.length];
  const rings = opts.rings ?? 13;
  const size = opts.size ?? 200;
  const c = size / 2;
  const maxR = size * 0.46;
  const minR = size * 0.05;
  // Core offset makes inner ridges loop off-centre, like a whorl.
  const coreX = ((b(0) - 128) / 128) * size * 0.06;
  const coreY = ((b(1) - 128) / 128) * size * 0.06;
  const paths: RidgePath[] = [];
  const STEPS = 72;
  for (let i = 0; i < rings; i++) {
    const t = i / (rings - 1);
    const r = minR + (maxR - minR) * t;
    const k = (i * 5) % 28;
    const amps = [b(k + 2), b(k + 3), b(k + 4)].map((v) => ((v / 255) * 0.05 + 0.008) * (1 - t * 0.65));
    const phases = [b(k + 5), b(k + 6), b(k + 7)].map((v) => (v / 255) * Math.PI * 2);
    const ox = c + coreX * (1 - t), oy = c + coreY * (1 - t);
    // Each ridge has one break (ridge ending); its position and length come from the digest.
    const gapStart = (b((k + 9) % 32) / 255) * Math.PI * 2;
    const gap = i < 2 ? 0 : 0.25 + (b((k + 11) % 32) / 255) * 0.6;
    const span = Math.PI * 2 - gap;
    const pts: [number, number][] = [];
    const count = gap === 0 ? STEPS : Math.max(8, Math.round((STEPS * span) / (Math.PI * 2)));
    for (let s = 0; s < count; s++) {
      const th = gap === 0 ? (s / count) * Math.PI * 2 : gapStart + (s / (count - 1)) * span;
      const wob = 1 + amps[0] * Math.sin(2 * th + phases[0]) + amps[1] * Math.sin(3 * th + phases[1]) + amps[2] * Math.sin(5 * th + phases[2]);
      // Slight vertical stretch reads as a fingertip rather than a target.
      pts.push([ox + Math.cos(th) * r * wob * 0.86, oy + Math.sin(th) * r * wob * 1.08]);
    }
    paths.push({ d: smoothClosedOrOpen(pts, gap === 0), opacity: 0.35 + 0.65 * (1 - Math.abs(t - 0.45)) });
  }
  return paths;
}
