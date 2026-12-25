/* eslint-disable @next/next/no-img-element -- ImageResponse (satori) renders plain <img> only */
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Shared Open Graph card, so every page gets its own preview in the same design. */
export const ogSize = { width: 1200, height: 630 };
export const ogContentType = "image/png";

// Same geometry as BrandMark (components/RidgeMark.tsx).
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><g stroke="#A7B2FF" stroke-width="4"><path d="M32 8a18 18 0 0 0-18 18v12a18 18 0 0 0 18 18"/><path d="M32 15a11 11 0 0 0-11 11v12a11 11 0 0 0 11 11"/><path d="M32 22a4 4 0 0 0-4 4v12a4 4 0 0 0 4 4"/></g><path fill="#A7B2FF" d="M35 6.23A20 20 0 0 1 52 26v12a20 20 0 0 1-17 19.77z"/></svg>`;
const svgSrc = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

export interface OgCard {
  /** Small label above the headline, e.g. "Playground". */
  kicker: string;
  /** Headline, one entry per line. The last line is drawn in lavender. */
  lines: string[];
  sub: string;
  /** Path under public/ of a partner wordmark (SVG), drawn as "Tactveil × partner". */
  partnerLogo?: string;
}

// Instrument Sans (SIL OFL 1.1), the site font. Satori needs static TTFs, not the variable font.
const font = (weight: 400 | 600) => readFile(join(process.cwd(), "assets/fonts", `InstrumentSans-${weight}.ttf`));

export async function ogImage({ kicker, lines, sub, partnerLogo }: OgCard): Promise<ImageResponse> {
  const [regular, semibold] = await Promise.all([font(400), font(600)]);
  const partner = partnerLogo ? svgSrc(await readFile(join(process.cwd(), "public", partnerLogo), "utf8")) : null;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "radial-gradient(80% 90% at 30% 20%, #2C3270 0%, #080A0F 70%)", padding: "64px 80px", color: "#ECEEF2", fontFamily: "Instrument Sans" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <img width={52} height={52} alt="" src={svgSrc(MARK)} />
          <div style={{ fontSize: 36, fontWeight: 600, letterSpacing: -1 }}>Tactveil</div>
          {partner && <div style={{ fontSize: 36, color: "#8A93A6", marginLeft: 6, marginRight: 6 }}>×</div>}
          {partner && <img height={50} width={166} alt="" src={partner} />}
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 26, color: "#A7B2FF", letterSpacing: 4, textTransform: "uppercase", marginBottom: 18 }}>{kicker}</div>
          {lines.map((line, i) => (
            <div key={i} style={{ fontSize: 76, fontWeight: 600, lineHeight: 1.02, letterSpacing: -3, color: i === lines.length - 1 ? "#A7B2FF" : "#ECEEF2" }}>
              {line}
            </div>
          ))}
          <div style={{ fontSize: 28, color: "#8A93A6", marginTop: 26 }}>{sub}</div>
        </div>
      </div>
    ),
    {
      ...ogSize,
      fonts: [
        { name: "Instrument Sans", data: regular, weight: 400, style: "normal" },
        { name: "Instrument Sans", data: semibold, weight: 600, style: "normal" },
      ],
    },
  );
}
