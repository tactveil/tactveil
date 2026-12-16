import { ImageResponse } from "next/og";
import { ridgePaths } from "@/components/ridge";
import { BRAND_DIGEST } from "@/components/RidgeMark";

export const alt = "Tactveil: biometric security that never sees a biometric";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" fill="none">${ridgePaths(BRAND_DIGEST, { rings: 15, size: 400 })
    .map((p) => `<path d="${p.d}" stroke="#A7B2FF" stroke-width="1.8" stroke-linecap="round" opacity="${p.opacity.toFixed(2)}"/>`)
    .join("")}</svg>`;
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
        <img width={360} height={360} alt="" src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} />
      </div>
    ),
    size,
  );
}
