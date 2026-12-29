import { afterEach, expect, it, vi } from "vitest";
import { activeSatRushRound, satRushDeployment } from "../lib/satrush";

afterEach(() => { vi.unstubAllGlobals(); });

it("uses only the active round and refreshes it on every check", async () => {
  const feed = vi.fn()
    .mockResolvedValueOnce(Response.json({ data: [{ id: 1, state: "finished" }, { id: 2, state: "active" }] }))
    .mockResolvedValueOnce(Response.json({ data: [{ id: 2, state: "finished" }] }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", feed);
  expect(await activeSatRushRound()).toBe(2);
  expect(await activeSatRushRound()).toBeNull();
  await expect(activeSatRushRound()).rejects.toThrow("unavailable");
});

it("limits simulated deployments to one valid tile and exactly one USDC", () => {
  const payload = { roundId: 2, tile: 21, amountMinor: "1000000", asset: "USDC" };
  expect(satRushDeployment.parse(payload)).toEqual(payload);
  for (const change of [{ tile: 0 }, { tile: 22 }, { tile: 1.5 }, { roundId: -1 }, { amountMinor: "2000000" }, { asset: "SOL" }, { extra: true }]) {
    expect(satRushDeployment.safeParse({ ...payload, ...change }).success).toBe(false);
  }
});

it("does not choose a round when two rounds claim to be active", async () => {
  vi.stubGlobal("fetch", async () => Response.json({
    data: [{ id: 12, state: "active" }, { id: 13, state: "active" }],
  }));
  expect(await activeSatRushRound()).toBeNull();
});

it("rejects malformed feed entries even alongside a valid round", async () => {
  vi.stubGlobal("fetch", async () => Response.json({
    data: [{ id: 12, state: "active" }, { id: "13", state: "active" }],
  }));
  await expect(activeSatRushRound()).rejects.toThrow();
});
