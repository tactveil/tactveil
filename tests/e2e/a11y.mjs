// WCAG 2.2 AA automated scan (axe-core) of public pages. Automated checks catch a subset of issues only.
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";

const API = process.env.TACTVEIL_API_URL ?? "http://localhost:3000";
const PAGES = ["/", "/playground", "/docs", "/products/verify", "/security", "/pricing", "/login", "/signup", "/status", "/verify"];
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
let failures = 0;
for (const p of PAGES) {
  await page.goto(API + p);
  await page.waitForTimeout(1600); // let the hero draw-in finish
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  failures += r.violations.length;
  console.log(`${r.violations.length ? "FAIL" : "PASS"}  ${p}${r.violations.map((v) => `\n      ${v.id} (${v.impact}): ${v.nodes.length} node(s) e.g. ${v.nodes[0].target.join(" ")}`).join("")}`);
}
await browser.close();
process.exitCode = failures ? 1 : 0;
