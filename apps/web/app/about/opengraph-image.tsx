import { ogContentType, ogImage, ogSize } from "@/lib/og";

export const alt = "About Tactveil";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({ kicker: "About", lines: ["Security that never", "sees a biometric."], sub: "Why we build Tactveil" });
}
