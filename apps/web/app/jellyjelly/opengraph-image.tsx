import { ogContentType, ogImage, ogSize } from "@/lib/og";

export const alt = "Tactveil × JellyJelly: passkey-approved tips";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({
    kicker: "Live demo",
    lines: ["Tip a creator.", "Approve it once."],
    sub: "Your passkey approves one exact tip on a live JellyJelly post",
    partnerLogo: "partners/jellyjelly-logo.svg",
  });
}
