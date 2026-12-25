import { describe, expect, it } from "vitest";
import { toPost } from "../lib/jellyjelly";

const raw = {
  id: "01MAQ8VGYKSP89EQ2XZRNTGBKP",
  title: "",
  summary: "A short summary",
  thumbnail_url: "https://dist.jellyjelly.com/01MAQ8VGYKSP89EQ2XZRNTGBKP/photo.jpeg",
  participants: [{ username: "sparkles", full_name: "S" }],
  tip_mint: { id: "FeR8VBqNRSUD5NtXAj2n3j1dAHkZHfyDktKuLXD4pump", symbol: "jellyjelly", name: "x" },
};

describe("toPost", () => {
  it("maps a JellyJelly post and falls back to the summary for the title", () => {
    expect(toPost(raw)).toEqual({
      id: raw.id,
      title: "A short summary",
      creators: ["sparkles"],
      thumbnail: raw.thumbnail_url,
      mint: { id: raw.tip_mint.id, symbol: "jellyjelly" },
    });
  });

  it("drops thumbnails outside JellyJelly's CDN", () => {
    expect(toPost({ ...raw, thumbnail_url: "https://evil.example/x.jpg" })?.thumbnail).toBeNull();
  });

  it("rejects malformed posts", () => {
    expect(toPost({ ...raw, id: "../etc" })).toBeNull();
    expect(toPost({ ...raw, participants: [] })).toBeNull();
    expect(toPost(null)).toBeNull();
  });
});
