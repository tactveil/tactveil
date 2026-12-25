import { ogContentType, ogImage, ogSize } from "@/lib/og";

export const alt = "Tactveil SDKs";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({ kicker: "SDKs", lines: ["One browser SDK.", "One server SDK."], sub: "Browser, React, Node.js and Solana" });
}
