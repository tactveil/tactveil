import { ogContentType, ogImage, ogSize } from "@/lib/og";

export const alt = "Tactveil architecture";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({ kicker: "Architecture", lines: ["How an approval", "is made and spent."], sub: "From passkey to signed token to single-use verification" });
}
