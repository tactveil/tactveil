import { afterEach, expect, it, vi } from "vitest";
import { clientIp, route } from "@/lib/http";
import { many } from "@/lib/db";
import { rateBucket } from "@/lib/crypto";

afterEach(() => { vi.unstubAllEnvs(); });

it("only uses the configured proxy hop and ignores untrusted IP headers", () => {
  const req = new Request("https://example.test", {
    headers: { "x-forwarded-for": "192.0.2.1, 192.0.2.2", "x-real-ip": "192.0.2.3" },
  });
  vi.stubEnv("TACTVEIL_TRUSTED_PROXIES", "0");
  expect(clientIp(req)).toBe("direct");
  vi.stubEnv("TACTVEIL_TRUSTED_PROXIES", "1");
  expect(clientIp(req)).toBe("192.0.2.2");
  vi.stubEnv("TACTVEIL_TRUSTED_PROXIES", "3");
  expect(clientIp(req)).toBe("direct");
});

it("shares a quota across handlers and resets expired windows", async () => {
  const handler = (scope: string) => route(async () => true, { rateLimit: { max: 3, scope } });
  const req = new Request("https://example.test");
  const responses = await Promise.all(Array.from({ length: 10 }, () => handler("shared")(req, {})));
  expect(responses.filter(r => r.status === 200)).toHaveLength(3);
  expect(responses.filter(r => r.status === 429)).toHaveLength(7);
  expect((await handler("other")(req, {})).status).toBe(200);
  await many("UPDATE rate_windows SET expires_at = now() WHERE bucket = $1", [rateBucket("shared", "direct")]);
  expect((await handler("shared")(req, {})).status).toBe(200);
});
