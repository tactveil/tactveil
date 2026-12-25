import { ogContentType, ogImage, ogSize } from "@/lib/og";

export const alt = "Tactveil playground: real passkey and post-quantum demos";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({ kicker: "Playground", lines: ["Real cryptography,", "in your browser."], sub: "Passkeys, one-time approvals, ZK proofs, ML-DSA and ML-KEM" });
}
