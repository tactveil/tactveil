import { ogContentType, ogImage, ogSize } from "@/lib/og";

export const alt = "Tactveil × NULL403: a passkey answers the AI agent";
export const size = ogSize;
export const contentType = ogContentType;

export default function Image() {
  return ogImage({
    kicker: "Live demo",
    lines: ["The agent asks.", "Your passkey decides."],
    sub: "One exact NULL403 request, approved once with a passkey",
    partnerLogo: "partners/null403-logo.svg",
  });
}
