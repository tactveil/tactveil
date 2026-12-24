import { ImageResponse } from "next/og";

export const alt = "Tactveil: biometric security that never sees a biometric";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  // Same geometry as BrandMark (components/RidgeMark.tsx).
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><g stroke="#A7B2FF" stroke-width="4"><path d="M32 8a18 18 0 0 0-18 18v12a18 18 0 0 0 18 18"/><path d="M32 15a11 11 0 0 0-11 11v12a11 11 0 0 0 11 11"/><path d="M32 22a4 4 0 0 0-4 4v12a4 4 0 0 0 4 4"/></g><path fill="#A7B2FF" d="M35 6.23A20 20 0 0 1 52 26v12a20 20 0 0 1-17 19.77z"/></svg>`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", background: "radial-gradient(80% 90% at 30% 20%, #2C3270 0%, #080A0F 70%)", padding: "0 90px", color: "#ECEEF2" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 34, color: "#A7B2FF" }}>Tactveil</div>
          <div style={{ fontSize: 72, fontWeight: 600, lineHeight: 1.02, letterSpacing: -3, marginTop: 20 }}>Biometric security</div>
          <div style={{ fontSize: 72, fontWeight: 600, lineHeight: 1.02, letterSpacing: -3 }}>that never sees</div>
          <div style={{ fontSize: 72, fontWeight: 600, lineHeight: 1.02, letterSpacing: -3 }}>a biometric.</div>
          <div style={{ fontSize: 28, color: "#8A93A6", marginTop: 30 }}>Passkeys, action approvals, private proofs, post-quantum signatures</div>
        </div>
        <img width={300} height={300} style={{ position: "absolute", right: 80, top: 165 }} alt="" src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} />
      </div>
    ),
    size,
  );
}
