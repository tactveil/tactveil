import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const site = process.env.TACTVEIL_ORIGIN ?? "http://localhost:3000";
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/dashboard", "/api/"] }], sitemap: `${site}/sitemap.xml` };
}
