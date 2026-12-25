import { z } from "zod";
import { ApiError } from "./http";

/**
 * Read-only client for JellyJelly's public API (api.jellyjelly.com), used by the playground's
 * unofficial tip demo. JellyJelly is external: every response is validated before use.
 */
const API = "https://api.jellyjelly.com/v3/jelly";
const TIMEOUT_MS = 8_000;
export const JELLY_ID = /^[0-9A-Z]{26}$/;

const Jelly = z.object({
  id: z.string().regex(JELLY_ID),
  title: z.string().nullish(),
  summary: z.string().nullish(),
  thumbnail_url: z.string().nullish(),
  participants: z.array(z.object({ username: z.string().min(1).max(64) })).min(1),
  tip_mint: z.object({ id: z.string().max(64), symbol: z.string().max(32) }).nullish(),
});

export interface JellyPost {
  id: string;
  title: string;
  creators: string[];
  thumbnail: string | null;
  mint: { id: string; symbol: string } | null;
}

export function toPost(raw: unknown): JellyPost | null {
  const r = Jelly.safeParse(raw);
  if (!r.success) return null;
  const j = r.data;
  const thumb = j.thumbnail_url ?? "";
  return {
    id: j.id,
    title: (j.title || j.summary || "Untitled jelly").slice(0, 120),
    creators: j.participants.map((p) => p.username),
    thumbnail: thumb.startsWith("https://dist.jellyjelly.com/") ? thumb : null,
    mint: j.tip_mint ? { id: j.tip_mint.id, symbol: j.tip_mint.symbol } : null,
  };
}

async function get(url: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: "application/json" }, cache: "no-store" });
  } catch {
    throw new ApiError(502, "jellyjelly_unavailable", "JellyJelly API did not respond");
  }
  if (res.status === 404) throw new ApiError(404, "jelly_not_found", "No such jelly");
  if (!res.ok) throw new ApiError(502, "jellyjelly_unavailable", `JellyJelly API returned ${res.status}`);
  return res.json();
}

export async function recentJellies(limit = 3): Promise<JellyPost[]> {
  const body = (await get(`${API}/search?page_size=12`)) as { jellies?: unknown };
  const list = Array.isArray(body?.jellies) ? body.jellies : [];
  // Prefer posts with a thumbnail and a tip token, so the demo has something to show and tip.
  return list.map(toPost).filter((p): p is JellyPost => !!p && !!p.thumbnail && !!p.mint).slice(0, limit);
}

export async function jellyById(id: string): Promise<JellyPost> {
  if (!JELLY_ID.test(id)) throw new ApiError(400, "invalid_jelly", "Invalid jelly id");
  const body = (await get(`${API}/${id}`)) as { jelly?: unknown };
  const post = toPost(body?.jelly);
  if (!post) throw new ApiError(502, "jellyjelly_unexpected", "Unexpected JellyJelly response");
  return post;
}
