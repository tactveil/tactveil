import { expect, it, vi } from "vitest";
import { GET } from "@/app/api/v1/health/route";

const { one, publishedKeys } = vi.hoisted(() => ({ one: vi.fn(), publishedKeys: vi.fn() }));
vi.mock("@/lib/db", () => ({ one }));
vi.mock("@/lib/crypto", () => ({ publishedKeys }));

const ed = { alg: "Ed25519", status: "active", kid: "a" };
const pq = { ...ed, alg: "ML-DSA-65" };
it.each([
  [[ed, pq], 200],
  [[ed], 503],
  [[ed, { ...pq, status: "retired" }], 503],
  [[ed, { ...pq, kid: "b" }], 503],
] as const)("checks the active issuer pair %j", async (keys, status) => {
  one.mockResolvedValue({ ok: 1 });
  publishedKeys.mockResolvedValue({ keys, manifestSignature: "signed" });
  const response = await GET();
  expect(response.status).toBe(status);
  expect(response.headers.get("cache-control")).toBe("no-store");
});

it("keeps database errors private", async () => {
  one.mockRejectedValueOnce(new Error("private details"));
  const response = await GET();
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ status: "unavailable" });
});
