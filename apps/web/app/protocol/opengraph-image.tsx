import { ogContentType, ogImage, ogSize } from "@/lib/og";

export const alt = "Tactveil on Solana";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({ kicker: "Protocol", lines: ["Verified on Solana.", "Spent once, on-chain."], sub: "An on-chain program checks the signature and burns a nullifier" });
}
