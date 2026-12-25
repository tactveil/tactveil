import { ogContentType, ogImage, ogSize } from "@/lib/og";

export const alt = "Verify Tactveil's keys yourself";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({ kicker: "Verify it yourself", lines: ["Don't trust us.", "Check the signatures."], sub: "Live keys, an SLH-DSA-signed manifest, and an OpenSSL script" });
}
