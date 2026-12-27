import { SATRUSH_TILE_COUNT } from "./satrush-config";
import { z } from "zod";

const rounds = z.object({
  data: z.array(z.object({ id: z.int().positive(), state: z.string() })),
});

// Keep the playground limited to a single tile and a fixed simulated stake.
export const satRushDeployment = z.strictObject({
  roundId: z.int().positive(),
  tile: z.int().min(1).max(SATRUSH_TILE_COUNT),
  asset: z.literal("USDC"),
  amountMinor: z.literal("1000000"),
});

export async function activeSatRushRound() {
  const response = await fetch("https://api.satrush.io/api/v1/rounds?limit=3", {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
    redirect: "error",
  });
  if (!response.ok) throw new Error("SatRush feed unavailable");
  const { data } = rounds.parse(await response.json());
  const active = data.filter((round) => round.state === "active");
  return active.length === 1 ? active[0].id : null;
}
