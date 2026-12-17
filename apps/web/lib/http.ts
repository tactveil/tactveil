import "server-only";
import { isIP } from "node:net";
import { one, many } from "./db";
import { rateBucket } from "./crypto";
import { randomUUID } from "node:crypto";
import { z } from "zod";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const bad = (code: string, message: string) => new ApiError(400, code, message);
export const unauthorized = (message = "missing or invalid credentials") => new ApiError(401, "unauthorized", message);
export const forbidden = (code: string, message: string) => new ApiError(403, code, message);
export const notFound = (message = "not found") => new ApiError(404, "not_found", message);
export const conflict = (code: string, message: string) => new ApiError(409, code, message);

type Handler<C> = (req: Request, ctx: C, meta: { requestId: string; cors: Headers }) => Promise<unknown>;

export interface RouteOptions<C> {
  /** public browser endpoint: CORS reflected only for origins the project allows (set by the handler) */
  cors?: boolean;
  /** requests per minute per client IP for this route */
  rateLimit?: { max: number; scope: string | ((ctx: C) => Promise<string>) };
}

/** Wraps a route: request id, uniform envelope {data}|{error}, error mapping, rate limiting. */
export function route<C = unknown>(fn: Handler<C>, opts: RouteOptions<C> = {}) {
  return async (req: Request, ctx: C): Promise<Response> => {
    const requestId = randomUUID();
    const cors = new Headers();
    const headers = (extra?: Headers) => {
      const h = new Headers({ "x-request-id": requestId, "cache-control": "no-store" });
      extra?.forEach((v, k) => h.set(k, v));
      return h;
    };
    try {
      if (opts.rateLimit) {
        const { max, scope } = opts.rateLimit;
        await limit(typeof scope === "string" ? scope : await scope(ctx), clientIp(req), max);
      }
      const data = await fn(req, ctx, { requestId, cors });
      return Response.json({ data, requestId }, { headers: headers(cors) });
    } catch (e) {
      if (e instanceof ApiError) {
        return Response.json({ error: { code: e.code, message: e.message }, requestId }, { status: e.status, headers: headers(cors) });
      }
      if (e instanceof z.ZodError) {
        const message = e.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
        return Response.json({ error: { code: "invalid_request", message }, requestId }, { status: 400, headers: headers(cors) });
      }
      // Log full context server-side; never leak internals to the client.
      console.error(JSON.stringify({ level: "error", requestId, path: new URL(req.url).pathname, error: String(e), stack: (e as Error)?.stack }));
      return Response.json({ error: { code: "internal_error", message: "internal error" }, requestId }, { status: 500, headers: headers(cors) });
    }
  };
}

/** Preflight for browser endpoints. Allowed origin is enforced on the actual request, per project. */
export function preflight(req: Request): Response {
  const origin = req.headers.get("origin");
  return new Response(null, {
    status: 204,
    headers: {
      ...(origin ? { "access-control-allow-origin": origin, vary: "origin" } : {}),
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "content-type",
      "access-control-max-age": "600",
    },
  });
}

const MAX_BODY = 256_000;

/** Reads the body with a hard byte cap (Content-Length can be absent with chunked encoding). */
export async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) throw new ApiError(413, "payload_too_large", "request body exceeds 256 KB");
  const reader = req.body?.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) {
      await reader.cancel();
      throw new ApiError(413, "payload_too_large", "request body exceeds 256 KB");
    }
    chunks.push(value);
  }
  let json: unknown;
  try {
    json = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw bad("invalid_json", "request body must be JSON");
  }
  return schema.parse(json);
}

/**
 * Client IP for rate limiting. X-Forwarded-For is client-controlled unless a proxy you run
 * appends to it: set TACTVEIL_TRUSTED_PROXIES to the number of proxies in front of this server
 * (e.g. 1 behind one load balancer) and the address that proxy saw is used.
 */
export function clientIp(req: Pick<Request, "headers">): string {
  const hops = Number(process.env.TACTVEIL_TRUSTED_PROXIES ?? 0);
  if (!Number.isSafeInteger(hops) || hops < 1) return "direct";
  const chain = (req.headers.get("x-forwarded-for") ?? "").split(",");
  const ip = chain[chain.length - hops]?.trim();
  if (!ip || ip.includes("%") || !isIP(ip)) return "direct";
  return isIP(ip) === 6 ? new URL(`http://[${ip}]/`).hostname : ip;
}

// A single database statement admits at most max requests in each 60-second window.
export async function limit(scope: string, ip: string, max: number): Promise<void> {
  const admitted = await one(
    `INSERT INTO rate_windows (bucket, expires_at, hits)
     VALUES ($1, now() + interval '60 seconds', 1)
     ON CONFLICT (bucket) DO UPDATE SET
       hits = CASE WHEN rate_windows.expires_at <= now() THEN 1 ELSE rate_windows.hits + 1 END,
       expires_at = CASE WHEN rate_windows.expires_at <= now() THEN excluded.expires_at ELSE rate_windows.expires_at END
     WHERE rate_windows.expires_at <= now() OR rate_windows.hits < $2
     RETURNING hits`,
    [rateBucket(scope, ip), max],
  );
  if (!admitted) throw new ApiError(429, "rate_limited", "too many requests; retry in a minute");
  // Amortize bounded cleanup and recheck expiry so a concurrent reset survives.
  if (Math.random() < 0.01) {
    await many(`DELETE FROM rate_windows WHERE expires_at <= now() AND bucket IN
      (SELECT bucket FROM rate_windows WHERE expires_at <= now() ORDER BY expires_at LIMIT 500)`);
  }
}
