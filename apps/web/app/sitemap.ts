import type { MetadataRoute } from "next";
import { PRODUCTS } from "./products/[slug]/content";

export default function sitemap(): MetadataRoute.Sitemap {
  const site = process.env.TACTVEIL_ORIGIN ?? "http://localhost:3000";
  const routes = ["", "/protocol", "/developers", "/playground", "/jellyjelly", "/null403", "/verify", "/security", "/architecture", "/pricing", "/docs", "/changelog", "/status", "/about", "/privacy", "/terms", "/login", "/signup", ...Object.keys(PRODUCTS).map((s) => `/products/${s}`)];
  return routes.map((r) => ({ url: `${site}${r}`, changeFrequency: "weekly", priority: r === "" ? 1 : 0.6 }));
}
