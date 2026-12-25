import { ogContentType, ogImage, ogSize } from "@/lib/og";

export const alt = "Tactveil pricing";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({ kicker: "Pricing", lines: ["Start free.", "Every module included."], sub: "Self-host or talk to us for dedicated capacity" });
}
