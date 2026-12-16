#!/usr/bin/env node
/**
 * Brand images for GitHub, npm and X, generated from the same ridge geometry as the site's logo
 * (SHA-256("tactveil"), never a real fingerprint).
 *
 *   node scripts/brand-assets.mjs   ->  docs/brand/*.svg, *.png
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { ridgePaths } from "../apps/web/components/ridge.ts";

const OUT = path.resolve(import.meta.dirname, "../docs/brand");
const BRAND_DIGEST = "a2c1f8a1ac949a2d56fe4d9354fd229d074f3e38034a40f7e615031a908c453b";
const OBSIDIAN = "#080A0F";
const LAVENDER = "#A7B2FF";
const INK = "#ECEEF2";
const SLATE = "#8A93A6";
const FONT = "'Instrument Sans', 'Helvetica Neue', Arial, sans-serif";

/** The mark centred in a square, kept inside the middle 64% so circular crops never cut it. */
function markSvg(size, { rings = 13, stroke = 1.9 } = {}) {
  const inner = 400;
  const scale = (size * 0.64) / inner;
  const offset = (size - inner * scale) / 2;
  const paths = ridgePaths(BRAND_DIGEST, { rings, size: inner })
    .map((p) => `<path d="${p.d}" stroke="${LAVENDER}" stroke-width="${stroke}" stroke-linecap="round" fill="none" opacity="${p.opacity.toFixed(2)}"/>`)
    .join("");
  return `<g transform="translate(${offset} ${offset}) scale(${scale})">${paths}</g>`;
}

function avatar(size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs><radialGradient id="g" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#2C3270" stop-opacity="0.9"/><stop offset="1" stop-color="${OBSIDIAN}" stop-opacity="0"/></radialGradient></defs>
  <rect width="${size}" height="${size}" fill="${OBSIDIAN}"/>
  <circle cx="${size / 2}" cy="${size / 2}" r="${size * 0.46}" fill="url(#g)"/>
  ${markSvg(size)}
</svg>`;
}

/** Wide card with the mark and wordmark: GitHub social preview (1280x640) and X header (1500x500). */
function banner(w, h, tagline) {
  const mark = h * 0.6;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs><radialGradient id="g" cx="22%" cy="40%" r="70%"><stop offset="0" stop-color="#2C3270"/><stop offset="0.7" stop-color="${OBSIDIAN}"/></radialGradient></defs>
  <rect width="${w}" height="${h}" fill="url(#g)"/>
  <g transform="translate(${w * 0.07} ${(h - mark) / 2})">${markSvg(mark, { stroke: 2.2 }).replace("<g ", '<g opacity="0.95" ')}</g>
  <text x="${w * 0.07 + mark + w * 0.03}" y="${h * 0.48}" fill="${INK}" font-family="${FONT}" font-size="${h * 0.15}" font-weight="600" letter-spacing="-${h * 0.005}">Tactveil</text>
  <text x="${w * 0.07 + mark + w * 0.03}" y="${h * 0.6}" fill="${SLATE}" font-family="${FONT}" font-size="${h * 0.042}">${tagline}</text>
</svg>`;
}

const TAGLINE = "Biometric security that never sees a biometric.";
const ASSETS = [
  { name: "avatar", svg: avatar(1024), png: [1024, 512, 400] },
  { name: "social-preview", svg: banner(1280, 640, TAGLINE), png: [1280] },
  { name: "x-header", svg: banner(1500, 500, TAGLINE), png: [1500] },
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const a of ASSETS) {
  writeFileSync(path.join(OUT, `${a.name}.svg`), a.svg);
  const [, w, h] = a.svg.match(/width="(\d+)" height="(\d+)"/).map(Number);
  for (const target of a.png) {
    const scale = target / w;
    await page.setViewportSize({ width: target, height: Math.round(h * scale) });
    await page.setContent(`<html><body style="margin:0;background:${OBSIDIAN}"><div style="width:${w}px;height:${h}px;transform:scale(${scale});transform-origin:0 0">${a.svg}</div></body></html>`);
    const file = a.png.length > 1 ? `${a.name}-${target}.png` : `${a.name}.png`;
    await page.screenshot({ path: path.join(OUT, file), omitBackground: false });
    console.log(`docs/brand/${file}`);
  }
}
await browser.close();
