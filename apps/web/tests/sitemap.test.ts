import { describe, expect, it } from "vitest";
import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import sitemap from "../app/sitemap";

const appDir = join(import.meta.dirname, "../app");

describe("sitemap", () => {
  it("lists every top-level page that has its own link preview", () => {
    const urls = new Set(sitemap().map((e) => new URL(e.url).pathname));
    const withPreview = readdirSync(appDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(appDir, d.name, "opengraph-image.tsx")))
      .map((d) => `/${d.name}`);
    expect(withPreview.length).toBeGreaterThan(0);
    for (const route of withPreview) expect(urls, route).toContain(route);
  });
});
