import { ogContentType, ogImage, ogSize } from "@/lib/og";

export const alt = "Tactveil security model";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({ kicker: "Security", lines: ["What we guarantee,", "and what we don't."], sub: "Threat model, assumptions, and what happens if Tactveil is compromised" });
}
