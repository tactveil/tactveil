import { ogContentType, ogImage, ogSize } from "@/lib/og";

export const alt = "Tactveil documentation";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({ kicker: "Documentation", lines: ["Passkeys and approvals,", "in one afternoon."], sub: "Quickstart, concepts, SDK and REST API reference" });
}
